// 从 bundle 里提取全部地区的遭遇表（按 area 键）
import fs from 'node:fs';

const src = fs.readFileSync('D:/workspaces/pokecatch/app_curl.js', 'utf8');
const re = /"([a-z0-9:_-]+-area)"\s*:\s*(?=\[)/g;

function parseArray(s, start) {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

const table = {};
let m, ok = 0, bad = 0;
while ((m = re.exec(src)) !== null) {
  const key = m[1];
  const start = src.indexOf('[', m.index);
  const txt = parseArray(src, start);
  if (!txt) { bad++; continue; }
  try {
    const arr = JSON.parse(txt);
    if (Array.isArray(arr) && arr.length && Array.isArray(arr[0])) {
      if (!table[key] || arr.length > table[key].length) table[key] = arr;
      ok++;
    } else bad++;
  } catch (e) { bad++; }
}

const keys = Object.keys(table);
console.log('提取区域数:', keys.length, '| 成功', ok, '| 失败', bad);
const byPrefix = {};
for (const k of keys) {
  const p = k.includes(':') ? k.split(':')[0] : 'base';
  byPrefix[p] = (byPrefix[p] || 0) + 1;
}
console.log('按前缀:', JSON.stringify(byPrefix));

fs.writeFileSync('D:/workspaces/pokecatch/encounters_full.json', JSON.stringify(table), 'utf8');
console.log('已写入 encounters_full.json');

for (const k of ['rse:hoenn-route-124-area', 'celadon-city-area']) {
  if (table[k]) console.log('  ' + k + ' → ' + table[k].length + ' 条, 样例 ' + JSON.stringify(table[k][0]));
}
