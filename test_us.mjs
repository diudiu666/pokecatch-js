import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';

const PORT = 9222;
const get = p => new Promise((res, rej) => {
  const r = http.request({ host: '127.0.0.1', port: PORT, path: p }, x => {
    let b = ''; x.on('data', d => b += d); x.on('end', () => res(b));
  });
  r.on('error', rej); r.end();
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

class WS {
  constructor(s) { this.s = s; this.buf = Buffer.alloc(0); this.h = [];
    s.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.pump(); }); }
  pump() {
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      const mk = (b[1] & 0x80) !== 0; let len = b[1] & 0x7f, o = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); o = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); o = 10; }
      if (mk) o += 4;
      if (b.length < o + len) return;
      const msg = b.subarray(o, o + len).toString('utf8');
      this.buf = b.subarray(o + len);
      this.h.forEach(f => f(0, msg));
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
    s.on('data', on); s.once('error', j); setTimeout(() => j(new Error('timeout')), 5000);
  });
}
let id = 0;
const rpc = (ws, method, params = {}) => new Promise((res, rej) => {
  const i = ++id;
  const h = (op, msg) => { let j; try { j = JSON.parse(msg); } catch { return; }
    if (j.id === i) { ws.h = ws.h.filter(x => x !== h); j.error ? rej(new Error(JSON.stringify(j.error).slice(0, 300))) : res(j.result); } };
  ws.h.push(h); ws.send({ id: i, method, params });
  setTimeout(() => rej(new Error('rpc timeout ' + method)), 30000);
});

const list = JSON.parse(await get('/json/list'));
const page = list.find(t => t.type === 'page' && t.url.includes('pokecatch'));
const ws = await conn(page.webSocketDebuggerUrl);
await rpc(ws, 'Runtime.enable');

const ev = async (expr, byValue = true) => {
  const r = await rpc(ws, 'Runtime.evaluate', { expression: expr, returnByValue: byValue, awaitPromise: true });
  if (r.exceptionDetails) return 'EXC ' + (r.exceptionDetails.exception?.description || '').slice(0, 300);
  return byValue ? r.result.value : r;
};

const src = fs.readFileSync('D:/workspaces/pokecatch/pokecatch-stage.user.js', 'utf8');
console.log('脚本长度:', src.length);
// 先刷新，清掉上一次注入的 DOM
await rpc(ws, 'Runtime.evaluate', { expression: 'location.reload()' }).catch(() => {});
for (let i = 0; i < 40; i++) {
  await sleep(1000);
  const st = await rpc(ws, 'Runtime.evaluate', { expression: `document.readyState+'|'+!!document.querySelector('#app')+'|'+!!document.querySelector('#pcs-btn')`, returnByValue: true }).catch(() => null);
  if (st && String(st.result.value).startsWith('complete|true|false')) { console.log('页面就绪', i + 1, 's'); break; }
}
console.log('注入结果:', await ev(src + '\n//# sourceURL=pokecatch-stage.user.js'));
await sleep(500);
console.log('按钮存在:', await ev(`!!document.querySelector('#pcs-btn')`));
console.log('点开:', await ev(`document.querySelector('#pcs-btn').click(); 'ok'`));
await sleep(500);
const txt = await ev(`document.querySelector('#pcs-panel').innerText`);
console.log('\n===== 面板内容 =====\n' + txt);
console.log('\n可见:', await ev(`getComputedStyle(document.querySelector('#pcs-panel')).display`));
ws.s.destroy(); process.exit(0);
