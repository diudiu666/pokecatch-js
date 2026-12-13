// 提取「招式 → [状态, 触发率]」表（来自游戏代码）
const fs = require('fs');
const src = fs.readFileSync('D:/workspaces/pokecatch/app_curl.js', 'utf8');

// 定位包含 will-o-wisp 的那个对象
const anchor = src.indexOf('"will-o-wisp":["burn"');
if (anchor < 0) { console.log('未找到状态表锚点'); process.exit(1); }

// 向前找起始 {
let start = -1;
for (let i = anchor; i > anchor - 20000; i--) {
  if (src[i] === '{') {
    // 验证从这里能配平到 anchor 之后
    let depth = 0, inStr = false, esc = false;
    for (let k = i; k < src.length; k++) {
      const c = src[k];
      if (inStr) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) { if (k > anchor) { start = i; } break; } }
    }
    if (start > 0) break;
  }
}
if (start < 0) { console.log('未定位到对象起点'); process.exit(1); }

let depth = 0, inStr = false, esc = false, end = -1;
for (let k = start; k < src.length; k++) {
  const c = src[k];
  if (inStr) {
    if (esc) esc = false;
    else if (c === '\\') esc = true;
    else if (c === '"') inStr = false;
    continue;
  }
  if (c === '"') inStr = true;
  else if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = k + 1; break; } }
}

const txt = src.slice(start, end);
const jsonish = txt.replace(/([{,])\s*([a-zA-Z_$][\w$-]*)\s*:/g, '$1"$2":').replace(/,([}\]])/g, '$1');
let table;
try { table = JSON.parse(jsonish); } catch (e) { console.log('解析失败:', e.message.slice(0, 80)); process.exit(1); }

const keys = Object.keys(table);
console.log('招式状态条目:', keys.length);

const byStatus = {};
for (const [k, v] of Object.entries(table)) {
  const st = Array.isArray(v) ? v[0] : v;
  const p = Array.isArray(v) ? v[1] : null;
  (byStatus[st] = byStatus[st] || []).push(`${k}(${p})`);
}
for (const [st, list] of Object.entries(byStatus)) {
  console.log(`  ${st.padEnd(10)} ${String(list.length).padStart(3)} 个  例: ${list.slice(0, 5).join(', ')}`);
}

fs.writeFileSync('D:/workspaces/pokecatch/move_status.json', JSON.stringify(table), 'utf8');
console.log('已写入 move_status.json');
