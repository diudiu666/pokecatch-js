const fs = require('fs');
const p = 'D:/workspaces/pokecatch/verify_save.mjs';
let v = fs.readFileSync(p, 'utf8');

if (!v.includes('目标首领')) {
  const anchor = "const picked = rec.picked.map(p => p.m);";
  const add = `// 目标是谁（完全来自存档 + 代码）
const bt = SAVE.adv && SAVE.adv.battle;
if (bt && bt.trainer) {
  const foes = (bt.enemies || []).filter(e => e && e.hp > 0).map(e => \`\${name(e.id)}\${e.level}\`);
  console.log('\\n=== 当前战斗 ===');
  console.log('\\t' + bt.trainer, '| kind=' + bt.kind, '| league=' + !!bt.league, '| 敌方:', foes.join(' / ') || '(已清)');
  console.log('\\t判定:', live ? '首领战 → 按实时对手' : '非首领 → 忽略，按章节首领');
}
console.log('\\n=== 目标首领 ===');
fights.forEach(f => console.log('\\t' + (f.who || '?') + ' · ' + f.name + ' · 上限 ' + f.cap +
  ' · ' + f.foes.map(x => (name(x.id) + x.lv)).join(' / ')));

`;
  v = v.replace(anchor, add + anchor);
  fs.writeFileSync(p, v, 'utf8');
  console.log('已加入目标打印');
} else {
  console.log('已有目标打印');
}
