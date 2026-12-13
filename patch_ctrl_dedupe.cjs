const fs = require('fs');

// 1) gen.mjs：控制招按属性去重
let g = fs.readFileSync('D:/workspaces/pokecatch/gen.mjs', 'utf8');
const oldCtrl = `  for (const m of ctrl) {
    if (picked.length >= 2) break;              // 最多两个控制位
    if (usedKey.has(m.key)) continue;
    picked.push(m); usedKey.add(m.key);
  }`;
const newCtrl = `  const ctrlType = new Set();
  for (const m of ctrl) {
    if (picked.length >= 2) break;              // 最多两个控制位
    if (usedKey.has(m.key) || ctrlType.has(m.type)) continue;   // 同属性只留一个
    picked.push(m); usedKey.add(m.key); ctrlType.add(m.type);
  }`;
if (g.includes(oldCtrl)) {
  g = g.replace(oldCtrl, newCtrl);
  fs.writeFileSync('D:/workspaces/pokecatch/gen.mjs', g, 'utf8');
  console.log('gen: 控制招按属性去重已加');
} else console.log('gen: 未匹配');

// 2) 测试口径：纯控制招数量
let t = fs.readFileSync('D:/workspaces/pokecatch/test_boss.mjs', 'utf8');
t = t.replace('const n = moves(id).filter(m => m[4] && m[5] >= 30).length;',
              'const n = moves(id).filter(m => m[4] && !m[2]).length;');
t = t.replace('控制招超过 2 个的精灵数', '纯控制招超过 2 个的精灵数');
fs.writeFileSync('D:/workspaces/pokecatch/test_boss.mjs', t, 'utf8');
console.log('test: 口径更新', t.includes('m[4] && !m[2]'));
