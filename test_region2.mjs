import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
const PORT = 9223;
const get = p => new Promise((res, rej) => {
  const r = http.request({ host: '127.0.0.1', port: PORT, path: p }, x => { let b = ''; x.on('data', d => b += d); x.on('end', () => res(b)); });
  r.on('error', rej); r.end();
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
class WS {
  constructor(s) { this.s = s; this.buf = Buffer.alloc(0); this.h = [];
    s.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.pump(); }); }
  pump() { for (;;) { const b = this.buf; if (b.length < 2) return;
      const mk = (b[1] & 0x80) !== 0; let len = b[1] & 0x7f, o = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); o = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); o = 10; }
      if (mk) o += 4; if (b.length < o + len) return;
      const msg = b.subarray(o, o + len).toString('utf8'); this.buf = b.subarray(o + len);
      this.h.forEach(f => f(0, msg)); } }
  send(obj) { const d = Buffer.from(JSON.stringify(obj)); const m = crypto.randomBytes(4);
    let h; if (d.length < 126) h = Buffer.from([0x81, 0x80 | d.length]);
    else if (d.length < 65536) { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 0xfe; h.writeUInt16BE(d.length, 2); }
    else { h = Buffer.alloc(10); h[0] = 0x81; h[1] = 0xff; h.writeBigUInt64BE(BigInt(d.length), 2); }
    const p = Buffer.from(d); for (let i = 0; i < p.length; i++) p[i] ^= m[i % 4];
    this.s.write(Buffer.concat([h, m, p])); }
}
const conn = async url => {
  const u = new URL(url); const s = net.connect(+u.port, u.hostname);
  await new Promise((r, j) => { s.once('connect', r); s.once('error', j); });
  s.write(`GET ${u.pathname} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
  return await new Promise((r, j) => { let hb = Buffer.alloc(0);
    const on = d => { hb = Buffer.concat([hb, d]); const i = hb.indexOf('\r\n\r\n');
      if (i >= 0) { s.removeListener('data', on); const w = new WS(s); w.buf = hb.subarray(i + 4); r(w); } };
    s.on('data', on); s.once('error', j); setTimeout(() => j(new Error('timeout')), 5000); });
};
let id = 0;
const rpc = (ws, method, params = {}) => new Promise((res, rej) => { const i = ++id;
  const h = (op, msg) => { let j; try { j = JSON.parse(msg); } catch { return; }
    if (j.id === i) { ws.h = ws.h.filter(x => x !== h); j.error ? rej(new Error('bad')) : res(j.result); } };
  ws.h.push(h); ws.send({ id: i, method, params }); setTimeout(() => rej(new Error('timeout')), 20000); });

const page = JSON.parse(await get('/json/list')).find(t => t.type === 'page' && t.url.includes('pokecatch'));
const ws = await conn(page.webSocketDebuggerUrl);
await rpc(ws, 'Runtime.enable');
const ev = async e => { const r = await rpc(ws, 'Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }).catch(() => null);
  return !r ? null : r.exceptionDetails ? ('EXC ' + (r.exceptionDetails.exception?.description || '').slice(0, 160)) : r.result.value; };

await ev('location.reload()');
await sleep(7000);
for (let i = 0; i < 20; i++) {
  if (await ev(`document.readyState === 'complete' && !!document.querySelector('#app')`)) break;
  await sleep(500);
}

const fake = {
  v: 2,
  mons: [
    { uid: 'j1', id: 152, level: 5, reg: 'johto' },
    { uid: 'j2', id: 155, level: 6, reg: 'johto' },
    { uid: 'j3', id: 158, level: 5, reg: 'johto' },
    { uid: 'k1', id: 3, level: 95, reg: 'kanto' },
    { uid: 'k2', id: 130, level: 94, reg: 'kanto' },
    { uid: 'k3', id: 143, level: 94, reg: 'kanto' },
  ],
  team: ['k1', 'k2', 'k3'],
  adv: { chapter: 14, gyms: {}, badges: [], node: 0, battle: null },
  dex: {}, seen: {},
};
await ev(`window.__fake = ${JSON.stringify(JSON.stringify(fake))}; 'ok'`);
console.log('patch:', await ev(`
  (function(){
    const g = localStorage.getItem.bind(localStorage);
    localStorage.getItem = k => k === 'gachamon-save-v1' ? window.__fake : g(k);
    return localStorage.getItem('gachamon-save-v1').slice(0, 60);
  })()
`));
const src = fs.readFileSync('D:/workspaces/pokecatch/pokecatch-stage.user.js', 'utf8');
console.log('注入:', await ev(src + '\n//# sourceURL=pcs.user.js'));
await sleep(300);
await ev(`document.querySelectorAll('#pcs-panel').forEach(e=>e.remove()); document.querySelectorAll('#pcs-btn').forEach(e=>e.remove()); 'clean'`);
await ev(src + '\n//# sourceURL=pcs2.user.js');
await sleep(300);
await ev(`[...document.querySelectorAll('#pcs-btn')].pop().click(); 'ok'`);
await sleep(500);
const txt = await ev(`[...document.querySelectorAll('#pcs-panel')].pop().innerText`);
console.log('\n===== 面板（城都 · 3 只本地精灵）=====\n' + txt);
ws.s.destroy(); process.exit(0);
