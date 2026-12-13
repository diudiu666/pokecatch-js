import net from 'node:net';
import fs from 'node:fs';

const PIPE = '\\\\.\\pipe\\verge-mihomo';

function api(path, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(PIPE);
    let buf = '';
    let done = false;
    const finish = () => { if (!done) { done = true; try { sock.destroy(); } catch {} resolve(buf); } };
    sock.setTimeout(10000, finish);
    sock.on('connect', () => {
      const payload = body ? JSON.stringify(body) : '';
      const head = `${method} ${path} HTTP/1.1\r\nHost: localhost\r\n` +
        (body ? `Content-Type: application/json\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n` : '') +
        `Connection: close\r\n\r\n`;
      sock.write(head + payload);
    });
    sock.on('data', d => { buf += d.toString('utf8'); });
    sock.on('end', finish);
    sock.on('error', e => { if (!done) { done = true; reject(e); } });
  });
}

function parse(raw) {
  const idx = raw.indexOf('\r\n\r\n');
  const body = raw.slice(idx + 4);
  const s = body.indexOf('{');
  if (s < 0) return { status: raw.split('\r\n')[0], json: null };
  let depth = 0, i = s, inStr = false, esc = false;
  for (; i < body.length; i++) {
    const c = body[i];
    if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  let json = null;
  try { json = JSON.parse(body.slice(s, i)); } catch {}
  return { status: raw.split('\r\n')[0], json };
}

const [, , cmd, group, idxArg] = process.argv;
const out = [];
const log = s => { out.push(s); console.log(s); };

const r = await api('/proxies');
const { json } = parse(r);
const groups = json.proxies;

if (cmd === 'list') {
  for (const [name, g] of Object.entries(groups)) {
    if (g.type !== 'Selector' && g.type !== 'URLTest') continue;
    log(`[${g.type}] ${name} | now=${g.now} | all=${g.all?.length ?? 0}`);
  }
  const target = groups['节点选择'];
  if (target) {
    log('\n--- 节点选择 列表 ---');
    target.all.forEach((n, i) => log(`${i}\t${n}`));
  }
} else if (cmd === 'set') {
  const g = groups[group];
  if (!g) { log('没有这个组: ' + group); process.exit(1); }
  const idx = Number(idxArg);
  const name = g.all[idx] ?? idxArg;
  const res = await api(`/proxies/${encodeURIComponent(group)}`, 'PUT', { name });
  log(`切换到 ${group} -> ${name} : ${res.split('\r\n')[0]}`);
  const check = parse(await api('/proxies'));
  log(`现在 ${group} = ${check.json.proxies[group].now}`);
}
fs.writeFileSync('D:/workspaces/pokecatch/clash_out.txt', out.join('\n'), 'utf8');
