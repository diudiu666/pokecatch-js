const fs = require('fs');
const path = require('path');

const dir = process.env.LOCALAPPDATA + '\\Google\\Chrome\\User Data\\Default\\Local Storage\\leveldb';
const BLOCK = 32768;

// 按 LevelDB log 格式重组逻辑记录（FULL / FIRST+MIDDLE+LAST）
function readLog(buf) {
  const out = [];
  let cur = null;
  let pos = 0;
  while (pos < buf.length) {
    const blockEnd = Math.min(buf.length, (Math.floor(pos / BLOCK) + 1) * BLOCK);
    if (blockEnd - pos < 7) { pos = blockEnd; continue; }
    const len = buf.readUInt16LE(pos + 4);
    const type = buf[pos + 6];
    const start = pos + 7;
    if (start + len > blockEnd) { pos = blockEnd; continue; }
    const payload = buf.subarray(start, start + len);
    if (type === 1) { out.push(payload); cur = null; }
    else if (type === 2) { cur = [payload]; }
    else if (type === 3) { if (cur) cur.push(payload); }
    else if (type === 4) { if (cur) { cur.push(payload); out.push(Buffer.concat(cur)); cur = null; } }
    pos = start + len;
  }
  return out;
}

function extractJson(rec) {
  const sig = Buffer.from('{"v":2', 'utf16le');
  const i = rec.indexOf(sig);
  if (i < 0) return null;
  const tail = rec.subarray(i).toString('utf16le');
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
  if (end < 0) return null;
  const text = tail.slice(0, end);
  try { return { obj: JSON.parse(text), text }; } catch (e) { return null; }
}

let best = null;
for (const f of fs.readdirSync(dir)) {
  if (!/^\d+\.log$/.test(f)) continue;
  let buf;
  try { buf = fs.readFileSync(path.join(dir, f)); } catch (e) { continue; }
  const recs = readLog(buf);
  for (const r of recs) {
    const hit = extractJson(r);
    if (hit && (!best || hit.text.length > best.text.length)) best = { ...hit, file: f, size: buf.length };
  }
}

if (!best) { console.log('未找到存档'); process.exit(2); }

fs.writeFileSync('D:/workspaces/pokecatch/save.json', JSON.stringify(best.obj), 'utf8');
const s = best.obj;
console.log('来源:', best.file, '| 记录重构成功, JSON 字符:', best.text.length);
console.log('v:', s.v, '| 章:', s.adv.chapter, '| unlocked:', s.adv.unlocked);
console.log('deaths:', JSON.stringify(s.adv.deaths), '| badges:', (s.adv.badges || []).length);
console.log('箱子:', s.mons.length);
const mons = new Map(s.mons.map(m => [m.uid, m]));
console.log('\n队伍（存档顺序）:');
(s.team || []).forEach((u, i) => {
  const m = mons.get(u);
  console.log(`  ${i + 1}. id=${m ? m.id : '?'} lv=${m ? m.level : '?'} reg=${m ? m.reg : '?'}`);
});
const cnt = {};
for (const m of s.mons) cnt[m.reg || '?'] = (cnt[m.reg || '?'] || 0) + 1;
console.log('\n按地区统计:', JSON.stringify(cnt));
