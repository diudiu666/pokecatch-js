import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';

const PORT = 9222;
const get = (p) => new Promise((res, rej) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, path: p }, r => {
    let b = ''; r.on('data', d => b += d); r.on('end', () => res(b));
  });
  req.on('error', rej); req.end();
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

class WS {
  constructor(s) { this.s = s; this.buf = Buffer.alloc(0); this.h = [];
    s.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.pump(); }); }
  pump() {
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      const op = b[0] & 0xf, mk = (b[1] & 0x80) !== 0; let len = b[1] & 0x7f, o = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); o = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); o = 10; }
      if (mk) o += 4;
      if (b.length < o + len) return;
      const msg = b.subarray(o, o + len).toString('utf8');
      this.buf = b.subarray(o + len);
      this.h.forEach(f => f(op, msg));
    }
  }
  send(obj) {
    const d = Buffer.from(JSON.stringify(obj)); const m = crypto.randomBytes(4);
    let h;
    if (d.length < 126) h = Buffer.from([0x81, 0x80 | d.length]);
    else if (d.length < 65536) { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 0xfe; h.writeUInt16BE(d.length, 2); }
    else { h = Buffer.alloc(10); h[0] = 0x81; h[1] = 0xff; h.writeBigUInt64BE(BigInt(d.length), 2); }
    const p = Buffer.from(d); for (let i = 0; i < p.length; i++) p[i] ^= m[i % 4];
    this.s.write(Buffer.concat([h, m, p]));
  }
}

async function conn(url) {
  const u = new URL(url); const s = net.connect(+u.port, u.hostname);
  await new Promise((r, j) => { s.once('connect', r); s.once('error', j); });
  s.write(`GET ${u.pathname} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
  return await new Promise((r, j) => {
    let hb = Buffer.alloc(0);
    const on = d => { hb = Buffer.concat([hb, d]); const i = hb.indexOf('\r\n\r\n');
      if (i >= 0) { s.removeListener('data', on); const w = new WS(s); w.buf = hb.subarray(i + 4); r(w); } };
    s.on('data', on); s.once('error', j);
    setTimeout(() => j(new Error('timeout')), 5000);
  });
}

let id = 0;
const rpc = (ws, method, params = {}) => new Promise((res, rej) => {
  const i = ++id;
  const h = (op, msg) => { let j; try { j = JSON.parse(msg); } catch { return; }
    if (j.id === i) { ws.h = ws.h.filter(x => x !== h); j.error ? rej(new Error(JSON.stringify(j.error))) : res(j.result); } };
  ws.h.push(h); ws.send({ id: i, method, params });
  setTimeout(() => rej(new Error('rpc timeout')), 20000);
});

const list = JSON.parse(await get('/json/list'));
const page = list.find(t => t.type === 'page' && t.url.includes('pokecatch'));
console.log('page:', page?.url);
const ws = await conn(page.webSocketDebuggerUrl);
await rpc(ws, 'Runtime.enable');
const ev = async e => {
  const r = await rpc(ws, 'Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return 'EXC ' + (r.exceptionDetails.exception?.description || '').slice(0, 120);
  return r.result.value;
};
console.log('readyState:', await ev('document.readyState'));
console.log('#app:', await ev('!!document.querySelector("#app")'));
console.log('typeof a:', await ev('typeof window.a'));
console.log('I18N_DATA:', await ev('typeof window.I18N_DATA'), await ev('window.I18N_DATA && Object.keys(window.I18N_DATA)'));
console.log('save 长度:', await ev(`(localStorage.getItem('gachamon-save-v1')||'').length`));
console.log('chapter:', await ev(`JSON.parse(localStorage.getItem('gachamon-save-v1')).adv.chapter`));
console.log('可疑全局:', await ev(`JSON.stringify(Object.keys(window).filter(k=>/^(a|Game|App|STORY|POKEDEX|CONFIG|DSH|PC)/.test(k)))`));
ws.s.destroy(); process.exit(0);
