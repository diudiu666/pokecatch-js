const fs = require('fs');
const p = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(p, 'utf8');

const oldStrong = `  const strong = [...byType.values()].filter(m => m.power >= 40).sort((a, b) => b.score - a.score);
  for (const m of strong) {
    if (picked.length >= 6) break;
    if (usedKey.has(m.key)) continue;
    picked.push(m); usedKey.add(m.key);
  }`;

const newStrong = `  const strong = [...byType.values()].filter(m => m.power >= 40).sort((a, b) => b.score - a.score);
  const pickedTypes = new Set(picked.map(m => m.type));
  for (const m of strong) {
    if (picked.length >= 6) break;
    if (usedKey.has(m.key) || pickedTypes.has(m.type)) continue;   // 该属性已有招式就跳过
    picked.push(m); usedKey.add(m.key); pickedTypes.add(m.type);
  }`;

if (g.includes(oldStrong)) {
  g = g.replace(oldStrong, newStrong);
  fs.writeFileSync(p, g, 'utf8');
  console.log('strong 循环已按属性去重');
} else console.log('未匹配 strong');
