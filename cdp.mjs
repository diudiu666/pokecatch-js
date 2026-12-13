import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';

const PORT = 9222;
const OUT = 'D:/workspaces/pokecatch/save.json';

const get = (path, method = 'GET') => new Promise((res, rej) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, path, method }, r => {
    let b = '';
    r.on('data', d => b += d);
    r.on('end', () => res({ status: r.statusCode, body: b }));
  });
  req.on('error', rej);
  req.end();
});

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitChrome(n = 30) {
  for (let i = 0; i < n; i++) {
    try { const r = await get('/json/version'); if (r.status === 200) return JSON.parse(r.body); } catch {}
    await sleep(500);
  }
  throw new Error('Chrome 调试端口没起来');
}

class WS {
  constructor(sock) { this.sock = sock; this.buf = Buffer.alloc(0); this.handlers = []; this.open = true;
    sock.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.pump(); });
    sock.on('close', () => { this.open = false; }); }
  pump() {
    while (true) {
      const b = this.buf;
      if (b.length < 2) return;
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
    const masked = Buffer.from(data);
    for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
    this.sock.write(Buffer.concat([head, mask, masked]));
  }
}

async function connect(wsUrl) {
  const u = new URL(wsUrl);
  const sock = net.connect(+u.port, u.hostname);
  await new Promise((res, rej) => { sock.once('connect', res); sock.once('error', rej); });
  const key = crypto.randomBytes(16).toString('base64');
  sock.write(
    `GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
    `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
  let head = Buffer.alloc(0);
  const w = await new Promise((res, rej) => {
    const onData = d => { head = Buffer.concat([head, d]);
      const i = head.indexOf('\r\n\r\n');
      if (i >= 0) { sock.removeListener('data', onData); const rest = head.subarray(i + 4);
        const ws = new WS(sock); ws.buf = rest; res(ws); } };
    sock.on('data', onData);
    sock.once('error', rej);
    setTimeout(() => rej(new Error('ws handshake timeout')), 5000);
  });
  return w;
}

let idc = 0;
function rpc(ws, method, params = {}) {
  const id = ++idc;
  return new Promise((res, rej) => {
    const h = (op, msg) => {
      let j; try { j = JSON.parse(msg); } catch { return; }
      if (j.id === id) { ws.handlers = ws.handlers.filter(x => x !== h); j.error ? rej(new Error(JSON.stringify(j.error))) : res(j.result); }
    };
    ws.handlers.push(h);
    ws.send({ id, method, params });
    setTimeout(() => rej(new Error('rpc timeout ' + method)), 30000);
  });
}

const ver = await waitChrome();
console.log('Chrome:', ver.Browser);

let targets = JSON.parse((await get('/json/list')).body);
let page = targets.find(t => t.type === 'page' && t.url.includes('pokecatch'));
if (!page) {
  const r = await get('/json/new?url=' + encodeURIComponent('https://pokecatch-online.app/'), 'PUT');
  console.log('新建标签:', r.status);
  await sleep(2000);
  targets = JSON.parse((await get('/json/list')).body);
  page = targets.find(t => t.type === 'page' && t.url.includes('pokecatch')) || targets.find(t => t.type === 'page');
}
console.log('目标页面:', page.url);
const ws = await connect(page.webSocketDebuggerUrl);
await rpc(ws, 'Runtime.enable');

async function evalJS(expr, awaitPromise = false) {
  const r = await rpc(ws, 'Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval error');
  return r.result.value;
}

let save = null;
for (let i = 0; i < 20; i++) {
  try { save = await evalJS(`localStorage.getItem('gachamon-save-v1')`); if (save) break; } catch {}
  await sleep(1000);
}
if (save) {
  fs.writeFileSync(OUT, save, 'utf8');
  console.log('存档已保存, 长度', save.length, '字节, 写到', OUT);
} else {
  console.log('没读到存档（可能是新会话或还没进游戏）');
}

// 顺带看看全局有没有 a.Game
try {
  const probe = await evalJS(`(() => { try { return JSON.stringify({ a: typeof a, game: typeof (window.a && a.Game), keys: window.a && a.Game ? Object.keys(a.Game.S) : null }) } catch (e) { return 'ERR ' + e.message } })()`);
  console.log('全局探测:', probe);
} catch (e) { console.log('探测失败:', e.message); }
ws.sock.destroy();
process.exit(0);
