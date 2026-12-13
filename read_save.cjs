const fs = require('fs');
const path = require('path');

const dir = process.env.LOCALAPPDATA + '\\Google\\Chrome\\User Data\\Default\\Local Storage\\leveldb';
const sig = Buffer.from('{"v":2', 'utf16le');
// 优先读 .log（未压缩、最新），再退回 .ldb
const files = fs.readdirSync(dir)
  .filter(f => /\.(log|ldb)$/.test(f) && !/^LOG/.test(f))
  .map(f => ({ f, size: fs.statSync(path.join(dir, f)).size }))
  .sort((a, b) => (a.f.endsWith('.log') === b.f.endsWith('.log') ? b.size - a.size : a.f.endsWith('.log') ? -1 : 1));

let best = null;

for (const { f } of files) {
  let b;
  try { b = fs.readFileSync(path.join(dir, f)); } catch (e) { continue; }
  let from = 0;
  while (true) {
    const i = b.indexOf(sig, from);
    if (i < 0) break;
    from = i + 1;
    const tail = b.subarray(i, Math.min(b.length, i + 400000)).toString('utf16le');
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
    if (end < 0) continue;
    const text = tail.slice(0, end);
    let obj;
    try { obj = JSON.parse(text); } catch (e) { continue; }
    if (!obj || !obj.mons || !obj.adv) continue;
    if (!best || text.length > best.text.length) best = { obj, text, file: f };
  }
}

if (!best) { console.log('未找到存档'); process.exit(2); }

fs.writeFileSync('D:/workspaces/pokecatch/save.json', JSON.stringify(best.obj), 'utf8');

const save = best.obj;
console.log('来源:', best.file, '| JSON 字符:', best.text.length);
console.log('v:', save.v, '| 章:', save.adv.chapter, '| unlocked:', save.adv.unlocked);
console.log('deaths:', JSON.stringify(save.adv.deaths));
console.log('badges:', (save.adv.badges || []).length, '| 箱子:', save.mons.length);

const mons = new Map(save.mons.map(m => [m.uid, m]));
console.log('\n队伍（存档顺序）:');
(save.team || []).forEach((u, i) => {
  const m = mons.get(u);
  console.log(`  ${i + 1}. id=${m ? m.id : '?'} lv=${m ? m.level : '?'} reg=${m ? m.reg : '?'}`);
});
console.log('\n已写入 save.json');
