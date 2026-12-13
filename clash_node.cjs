// 通过 Clash Verge 的命名管道 API 查看/切换节点
const net = require('net');

const PIPE = '\\\\.\\pipe\\verge-mihomo';

function firstJson(t) {
  const i = t.indexOf('{');
  if (i < 0) return null;
  let d = 0, ins = false, esc = false;
  for (let k = i; k < t.length; k++) {
    const c = t[k];
    if (ins) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') ins = false;
      continue;
    }
    if (c === '"') ins = true;
    else if (c === '{') d++;
    else if (c === '}') { d--; if (d === 0) return t.slice(i, k + 1); }
  }
  return null;
}

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(PIPE);
    let buf = Buffer.alloc(0);
    const payload = body ? JSON.stringify(body) : null;
    let head = `${method} ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n`;
    if (payload) head += `Content-Type: application/json\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n`;
    head += '\r\n';
    sock.on('connect', () => { sock.write(head); if (payload) sock.write(payload); });
    sock.on('data', d => { buf = Buffer.concat([buf, d]); });
    sock.on('end', () => resolve(buf));
    sock.on('error', reject);
    setTimeout(() => { try { sock.destroy(); } catch (e) {} }, 20000);
  });
}

async function api(method, path, body) {
  const raw = await request(method, path, body);
  const s = raw.toString('utf8');
  const idx = s.indexOf('\r\n\r\n');
  const headers = idx < 0 ? s : s.slice(0, idx);
  let bodyText = idx < 0 ? '' : s.slice(idx + 4);
  if (/transfer-encoding:\s*chunked/i.test(headers)) {
    let out = '', i = 0;
    while (i < bodyText.length) {
      const nl = bodyText.indexOf('\r\n', i);
      if (nl < 0) break;
      const size = parseInt(bodyText.slice(i, nl), 16);
      if (!size) break;
      out += bodyText.slice(nl + 2, nl + 2 + size);
      i = nl + 2 + size + 2;
    }
    bodyText = out;
  }
  const json = firstJson(bodyText);
  return { status: headers.split('\r\n')[0], json: json ? JSON.parse(json) : null };
}

(async () => {
  const cmd = process.argv[2] || 'list';

  if (cmd === 'list') {
    const { json } = await api('GET', '/proxies');
    if (!json) { console.log('无法解析响应'); return; }
    const groups = Object.entries(json.proxies).filter(([, v]) => v.all && v.all.length);
    for (const [name, v] of groups.slice(0, 8)) {
      console.log(`[${name}] now=${v.now}`);
      console.log('   ' + v.all.slice(0, 14).join(' | '));
    }
  } else if (cmd === 'nodes') {
    const { json } = await api('GET', '/proxies/' + encodeURIComponent(process.argv[3]));
    console.log('now=' + json.now);
    json.all.forEach((n, i) => console.log(`  ${i + 1}. ${n}`));
  } else if (cmd === 'set') {
    const group = process.argv[3], node = process.argv[4];
    const r = await api('PUT', '/proxies/' + encodeURIComponent(group), { name: node });
    console.log('PUT', r.status);
    const after = await api('GET', '/proxies/' + encodeURIComponent(group));
    console.log('now =', after.json.now);
  }
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
