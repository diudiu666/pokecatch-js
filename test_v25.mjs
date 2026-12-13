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

const page = JSON.parse(await get('/json/list')).find(t => t.type === 'page');
if (!page) { console.log('没有可用页面'); process.exit(1); }
const ws = await conn(page.webSocketDebuggerUrl);
await rpc(ws, 'Runtime.enable');
const ev = async e => { const r = await rpc(ws, 'Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }).catch(() => null);
  return !r ? null : r.exceptionDetails ? ('EXC ' + (r.exceptionDetails.exception?.description || '').slice(0, 160)) : r.result.value; };

await rpc(ws, 'Page.enable');
await rpc(ws, 'Page.navigate', { url: 'https://pokecatch-online.app/' });
await sleep(8000);
for (let i = 0; i < 20; i++) { if (await ev(`!!document.querySelector('#app')`)) break; await sleep(500); }

const mk = (uid, id, lv) => ({ uid, id, level: lv, reg: 'johto', shiny: false, hp: 1, xp: 0 });
const weak = ['a', 'b', 'c', 'd', 'e', 'f'];
const strong = ['g', 'h', 'i', 'j', 'k', 'l'];
const fake = {
  v: 2,
  mons: [
    mk('a', 16, 10), mk('b', 19, 11), mk('c', 21, 9), mk('d', 41, 12), mk('e', 163, 8), mk('f', 161, 10),
    mk('g', 155, 62), mk('h', 152, 63), mk('i', 158, 61), mk('j', 95, 64), mk('k', 74, 63), mk('l', 66, 62),
  ],
  team: weak,
  adv: {
    chapter: 22, node: 0, badges: [],
    gyms: {},
    deaths: { 22: 3 },                     // 本章已经阵亡 3 次（= 输过）
    battle: { kind: 'trainer', league: false, enemies: [{ id: 3, level: 60 }] },  // 普通战斗进行中
  },
  dex: {}, seen: {},
};
await ev(`window.__fake=${JSON.stringify(JSON.stringify(fake))};'ok'`);
await ev(`(function(){const g=localStorage.getItem.bind(localStorage);
  localStorage.getItem=k=>k==='gachamon-save-v1'?window.__fake:g(k);
  localStorage.setItem('pcs-auto-apply','1'); localStorage.removeItem('pcs-last-apply');
  return 1;})()`);
console.log('注入前队伍:', await ev(`JSON.parse(localStorage.getItem('gachamon-save-v1')).team.join(',')`));

const src = fs.readFileSync('D:/workspaces/pokecatch/pokecatch-stage.user.js', 'utf8');
await ev(`document.querySelectorAll('#pcs-panel,#pcs-btn').forEach(e=>e.remove())`);
await ev(src + '\n//# sourceURL=pcs25.user.js');
console.log('已注入 v2.5.0，等待自动换阵（普通战斗中，且已有阵亡记录）...');
for (let i = 0; i < 18; i++) {
  await sleep(1000);
  const st = await ev(`localStorage.getItem('pcs-last-apply')`);
  const team = await ev(`JSON.parse(localStorage.getItem('gachamon-save-v1')).team.join(',')`);
  if (i % 3 === 0) console.log(`  ${i + 1}s team=${team} state=${st}`);
  if (team && team !== weak.join(',')) { console.log(`\n✅ 第 ${i + 1} 秒换阵成功: ${team}`); console.log('state:', st); break; }
}
const panel = await ev(`(()=>{const b=document.querySelectorAll('#pcs-btn');return b.length})()`);
console.log('面板按钮数（注入后）:', panel);
ws.s.destroy(); process.exit(0);
