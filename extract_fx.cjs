// 提取 FX_MOVES（招式效果表）
const fs = require('fs');
const src = fs.readFileSync('D:/workspaces/pokecatch/app_curl.js', 'utf8');

const start = src.indexOf('a.FX_MOVES=[');
if (start < 0) { console.log('未找到 FX_MOVES'); process.exit(1); }
const arrStart = src.indexOf('[', start);

function parseArray(s, i0) {
  let depth = 0, inStr = false, esc = false;
  for (let i = i0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) return s.slice(i0, i + 1); }
  }
  return null;
}

const txt = parseArray(src, arrStart);
if (!txt) { console.log('解析失败'); process.exit(1); }

// 对象字面量的 key 没有引号，转成 JSON
const jsonish = txt.replace(/([{,])([a-zA-Z_$][\w$]*)\s*:/g, '$1"$2":');
const arr = JSON.parse(jsonish);
console.log('FX_MOVES 条数:', arr.length);
console.log('字段:', [...new Set(arr.flatMap(o => Object.keys(o)))].join(','));

const fx = {};
for (const m of arr) {
  const k = m.f || '(无)';
  (fx[k] = fx[k] || []).push(m.n);
}
console.log('\n效果种类:', Object.keys(fx).length);
for (const [k, names] of Object.entries(fx).sort((a, b) => b[1].length - a[1].length)) {
  console.log(`  ${k.padEnd(14)} ${String(names.length).padStart(3)} 个   例: ${names.slice(0, 4).join(' / ')}`);
}

fs.writeFileSync('D:/workspaces/pokecatch/fx_moves.json', JSON.stringify(arr), 'utf8');
console.log('\n已写入 fx_moves.json');
