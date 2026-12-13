import fs from 'node:fs';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';

const PORT = 9222;
const get = (path, method = 'GET') => new Promise((res, rej) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, path, method }, r => {
    let b = ''; r.on('data', d => b += d); r.on('end', () => res({ status: r.statusCode, body: b }));
  });
  req.on('error', rej); req.end();
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

class WS {
  constructor(sock) { this.sock = sock; this.buf = Buffer.alloc(0); this.handlers = []; this.open = true;
    sock.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.pump(); });
    sock.on('close', () => { this.open = false; }); }
  pump() {
    while (true) {
      const b = this.buf; if (b.length < 2) return;
      const op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (masked) off += 4;
      if (b.length < off + len) return;
      const payload = b.subarray(off, off + len);
      this.buf = b.subarray(off + len);
      const msg = Buffer.from(payload).toString('utf8');
      this.handlers.forEach(h => h(op, msg));
    }
  }
  send(obj) {
    const data = Buffer.from(JSON.stringify(obj), 'utf8');
    const mask = crypto.randomBytes(4);
    let head;
    if (data.length < 126) head = Buffer.from([0x81, 0x80 | data.length]);
    else if (data.length < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 0xfe; head.writeUInt16BE(data.length, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 0xff; head.writeBigUInt64BE(BigInt(data.length), 2); }
    const m = Buffer.from(data);
    for (let i = 0; i < m.length; i++) m[i] ^= mask[i % 4];
    this.sock.write(Buffer.concat([head, mask, m]));
  }
}

async function connect(wsUrl) {
  const u = new URL(wsUrl);
  const sock = net.connect(+u.port, u.hostname);
  await new Promise((res, rej) => { sock.once('connect', res); sock.once('error', rej); });
  const key = crypto.randomBytes(16).toString('base64');
  sock.write(`GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
  return await new Promise((res, rej) => {
    let head = Buffer.alloc(0);
    const onData = d => {
      head = Buffer.concat([head, d]);
      const i = head.indexOf('\r\n\r\n');
      if (i >= 0) { sock.removeListener('data', onData); const ws = new WS(sock); ws.buf = head.subarray(i + 4); res(ws); }
    };
    sock.on('data', onData);
    sock.once('error', rej);
    setTimeout(() => rej(new Error('ws timeout')), 5000);
  });
}

let idc = 0;
function rpc(ws, method, params = {}) {
  const id = ++idc;
  return new Promise((res, rej) => {
    const h = (op, msg) => {
      let j; try { j = JSON.parse(msg); } catch { return; }
      if (j.id === id) { ws.handlers = ws.handlers.filter(x => x !== h); j.error ? rej(new Error(JSON.stringify(j.error))) : res(j.result); }
    };
    ws.handlers.push(h); ws.send({ id, method, params });
    setTimeout(() => rej(new Error('rpc timeout ' + method)), 30000);
  });
}

const targets = JSON.parse((await get('/json/list')).body);
const page = targets.find(t => t.type === 'page' && t.url.includes('pokecatch')) || targets.find(t => t.type === 'page');
const ws = await connect(page.webSocketDebuggerUrl);
await rpc(ws, 'Runtime.enable');

async function evalJS(expr) {
  const r = await rpc(ws, 'Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return 'EXC: ' + (r.exceptionDetails.exception?.description || '').slice(0, 200);
  return r.result.value;
}

for (let i = 0; i < 40; i++) {
  const ready = await evalJS(`document.readyState + '|' + !!document.querySelector('#app') + '|' + document.title`);
  if (String(ready).startsWith('complete|true')) break;
  await sleep(1000);
}
console.log('椤甸潰:', await evalJS(`document.readyState + ' / #app=' + !!document.querySelector('#app') + ' / ' + document.title`));
console.log('localStorage keys:', await evalJS(`JSON.stringify(Object.keys(localStorage))`));
console.log('save len:', await evalJS(`(localStorage.getItem('gachamon-save-v1')||'').length`));
console.log('globals:', await evalJS(`JSON.stringify(Object.keys(window).filter(k=>/^(a|Game|App|Save|POKEDEX|STORY|CONFIG|I18N)/.test(k)))`));
console.log('typeof a:', await evalJS(`typeof window.a`), '| a.Game:', await evalJS(`typeof (window.a && window.a.Game)`));
console.log('a keys:', await evalJS(`(()=>{try{return JSON.stringify(Object.getOwnPropertyNames(window.a).slice(0,40))}catch(e){return 'ERR '+e.message}})()`));
const save = await evalJS(`localStorage.getItem('gachamon-save-v1')`);
if (save && typeof save === 'string') {
  fs.writeFileSync('D:/workspaces/pokecatch/save.json', save, 'utf8');
  console.log('宸插啓鍑?save.json, 闀垮害', save.length);
}
ws.sock.destroy();
process.exit(0);

