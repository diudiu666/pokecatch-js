const fs = require('fs');
const path = require('path');

const dir = process.env.LOCALAPPDATA + '\\Google\\Chrome\\User Data\\Default\\Local Storage\\leveldb';
const sig = Buffer.from('{"v":2', 'utf16le');

const files = ['016157.log'];
for (const name of fs.readdirSync(dir)) {
  if (/^\d+\.log$/.test(name) && !files.includes(name)) files.push(name);
}

let best = null;
for (const f of files) {
  let b;
  try { b = fs.readFileSync(path.join(dir, f)); } catch (e) { console.log(f, '读取失败'); continue; }
  const i = b.indexOf(sig);
  console.log(f, 'size', b.length, 'offset', i);
  if (i < 0) continue;
  const tail = b.subarray(i).toString('utf16le');
  console.log('  tail 字符数', tail.length, '头:', JSON.stringify(tail.slice(0, 40)));
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let k = 0; k < tail.length; k++) {
    const ch = tail[k];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) { end = k + 1; break; } }
    }
  }
  console.log('  配平结束位置:', end, 'depth 残留:', depth);
  if (end < 0) continue;
  const text = tail.slice(0, end);
  try {
    const obj = JSON.parse(text);
    console.log('  JSON OK, mons', (obj.mons || []).length, 'adv?', !!obj.adv);
    if (obj.mons && obj.adv && (!best || text.length > best.text.length)) best = { obj, text, file: f };
  } catch (e) {
    console.log('  JSON 失败:', e.message.slice(0, 80));
  }
}

if (!best) { console.log('未找到'); process.exit(2); }
fs.writeFileSync('D:/workspaces/pokecatch/save.json', JSON.stringify(best.obj), 'utf8');
const s = best.obj;
console.log('\n来源', best.file, '| 章', s.adv.chapter, '| unlocked', s.adv.unlocked, '| 箱子', s.mons.length);
const mons = new Map(s.mons.map(m => [m.uid, m]));
console.log('队伍:');
(s.team || []).forEach((u, i) => { const m = mons.get(u); console.log(`  ${i + 1}. id=${m ? m.id : '?'} lv=${m ? m.level : '?'} reg=${m ? m.reg : '?'}`); });
