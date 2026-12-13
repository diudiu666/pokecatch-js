const fs = require('fs');
const ap = 'D:/workspaces/pokecatch/audit.mjs';
let a = fs.readFileSync(ap, 'utf8');

if (!a.includes('进化家族去重回归测试')) {
  const test = `
// ---- 进化家族去重：同一条进化链不能同时上 ----
console.log('\\n=== 进化家族去重回归测试 ===');
{
  const f = buildFights(36);
  const mk = (uid, id, level) => ({ uid, id, level, reg: 'hoenn' });
  const mons = [
    mk('a', 82, 33),   // 三合一磁怪（已在队）
    mk('b', 81, 30),   // 小磁怪（箱子里）
    mk('c', 66, 33),   // 小拳石
    mk('d', 74, 34),   // 隆隆石
    mk('e', 67, 32),   // 豪力
    mk('f', 75, 33),   // 隆隆岩
    mk('g', 68, 31),   // 怪力
    mk('h', 208, 30),  // 大钢蛇
  ];
  const rec = recommend({ mons, team: ['a'], adv: { unlocked: 36, badges: [] } }, f, 36);
  const ids = rec.picked.map(p => p.m.id);
  const famOf = id => (fam && fam[id]) || id;
  const fams = ids.map(famOf);
  const dup = fams.length !== new Set(fams).size;
  const hasBoth = ids.includes(81) && ids.includes(82);
  console.log('  选中:', ids.join(','), '| 家族:', fams.join(','));
  console.log('  同家族并选:', dup ? '❌' : '✅ 无');
  console.log('  同时选了小磁怪+三合一磁怪:', hasBoth ? '❌' : '✅ 否');
}
`;
  a = a + test;
  fs.writeFileSync(ap, a, 'utf8');
  console.log('测试已追加');
} else {
  console.log('测试已存在');
}
