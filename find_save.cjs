const fs = require('fs');
const path = require('path');

const dir = process.env.LOCALAPPDATA + '\\Google\\Chrome\\User Data\\Default\\Local Storage\\leveldb';
const pat = Buffer.from('{"v":2', 'utf16le');
const files = fs.readdirSync(dir).filter(f => /\.(ldb|log)$/.test(f));

for (const f of files) {
  let b;
  try { b = fs.readFileSync(path.join(dir, f)); } catch (e) { continue; }
  const i = b.indexOf(pat);
  if (i >= 0) {
    const head = b.subarray(i, i + 160).toString('utf16le');
    console.log(f, 'offset', i, JSON.stringify(head.slice(0, 70)));
  }
}
