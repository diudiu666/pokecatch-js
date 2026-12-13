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
    if (j.id === i) { ws.h = ws.h.filter(x => x !== h); j.error ? rej(new Error(JSON.stringify(j.error).slice(0, 200))) : res(j.result); } };
  ws.h.push(h); ws.send({ id: i, method, params });
  setTimeout(() => rej(new Error('rpc timeout')), 25000);
});

const page = JSON.parse(await get('/json/list')).find(t => t.type === 'page' && t.url.includes('pokecatch'));
const ws = await conn(page.webSocketDebuggerUrl);
await rpc(ws, 'Runtime.enable');
const ev = async e => {
  const r = await rpc(ws, 'Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }).catch(() => null);
  if (!r) return null;
  if (r.exceptionDetails) return 'EXC ' + (r.exceptionDetails.exception?.description || '').slice(0, 200);
  return r.result.value;
};

// 1) 故意把队伍换成 6 只等级最低的
console.log('打乱队伍:', await ev(`(()=>{
  const k='gachamon-save-v1'; const o=JSON.parse(localStorage.getItem(k));
  const weak=[...o.mons].sort((a,b)=>a.level-b.level).slice(0,6).map(m=>m.uid);
  o.team=weak; localStorage.setItem(k, JSON.stringify(o));
  return weak.length;
})()`));
await ev('location.reload()');
await sleep(6000);
for (let i = 0; i < 30; i++) {
  const st = await ev(`document.readyState+'|'+!!document.querySelector('#app')`);
  if (String(st).startsWith('complete|true')) break;
  await sleep(1000);
}
console.log('页面:', await ev('document.readyState'));

// 2) 注入插件并打开
const src = fs.readFileSync('D:/workspaces/pokecatch/pokecatch-stage.user.js', 'utf8');
await ev(src + '\n//# sourceURL=pcs.user.js');
await sleep(400);
await ev(`document.querySelector('#pcs-btn').click(); 'ok'`);
await sleep(600);
console.log('\n---- 面板 ----\n' + (await ev(`document.querySelector('#pcs-panel').innerText`)));

// 3) 找到应用按钮并点两次
const hasBtn = await ev(`[...document.querySelectorAll('#pcs-panel button')].some(b=>b.textContent.includes('应用这套'))`);
console.log('\n出现应用按钮:', hasBtn);
if (hasBtn) {
  await ev(`[...document.querySelectorAll('#pcs-panel button')].find(b=>b.textContent.includes('应用这套')).click(); 'armed'`);
  await sleep(200);
  console.log('第二次点击前文案:', await ev(`[...document.querySelectorAll('#pcs-panel button')].map(b=>b.textContent).join(' | ')`));
  await ev(`[...document.querySelectorAll('#pcs-panel button')].find(b=>b.textContent.includes('确认')).click(); 'applied'`);
  await sleep(5000);
  console.log('\n刷新后队伍:', await ev(`(()=>{
    const o=JSON.parse(localStorage.getItem('gachamon-save-v1'));
    const m=new Map(o.mons.map(x=>[x.uid,x]));
    return o.team.map(u=>{const x=m.get(u);return x?x.id+'@'+x.level:'?';}).join(', ');
  })()`));
  console.log('备份存在:', await ev(`!!localStorage.getItem('gachamon-save-backup-v1')`));
  console.log('章节:', await ev(`JSON.parse(localStorage.getItem('gachamon-save-v1')).adv.chapter`));
}
ws.s.destroy();
process.exit(0);
