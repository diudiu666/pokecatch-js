const fs = require('fs');
const p = 'D:/workspaces/pokecatch/test_boss.mjs';
let s = fs.readFileSync(p, 'utf8');

if (!s.includes('实时沿途目标')) {
  s = s.replace("return { buildFights, recommend, liveFight, leagueBlock, trashWeight, trashFight };",
                "return { buildFights, recommend, liveFight, leagueBlock, trashWeight, trashFight, fightsFor };");
  s = s.replace("const { buildFights, liveFight, leagueBlock, trashWeight } = fn(species, chapters, chart, eff, fam, trash, repOfType);",
                "const { buildFights, liveFight, leagueBlock, trashWeight, fightsFor } = fn(species, chapters, chart, eff, fam, trash, repOfType);");

  s += `
// ---- 实时沿途目标：非首领战斗必须进入评估，且能拉入克制属性 ----
console.log('\\n=== 实时沿途目标 回归 ===');
{
  const CH = 40;
  const ADV = CH - 1;
  const cap = chapters[CH].cap;
  // 造一个到上限、沿途掉 6 次的存档
  const team = ['a','b','c','d','e','f'];
  const base = team.map((uid, i) => ({ uid, id: [287, 214, 111, 331, 252, 81][i], level: cap }));
  const mkSave = (battle) => ({ team: team.slice(), mons: base.map(m => ({ ...m })), adv: { chapter: ADV, deaths: { [ADV]: 6 }, gyms: {}, battle } });

  // 1) 正在打火系非首领（熔岩队：煤炭龟 + 喷火驼）
  const fireSave = mkSave({ trainer: '熔岩队手下 Zoé', kind: 'trainer', enemies: [
    { id: 324, level: cap, hp: 100 }, { id: 323, level: cap, hp: 100 },
  ]});
  const f1 = fightsFor(fireSave, CH);
  const hasLive = f1.some(f => f.trash && f.live);
  console.log('  非首领战斗进入评估:', hasLive ? '✅' : '❌');
  const fireFoes = f1.filter(f => f.live).flatMap(f => f.foes.map(x => x.id));
  console.log('  实时敌人已纳入:', fireFoes.join(',') || '(空)', fireFoes.includes(324) ? '✅' : '❌');

  // 2) 推荐里应出现能克制火的水/岩/地
  const rec = recommend(fireSave, f1, CH);
  const picked = rec.picked.map(x => x.m);
  const typesOf = m => species[m.id][1];
  const hasWater = picked.some(m => typesOf(m).includes('water'));
  const hasGround = picked.some(m => typesOf(m).includes('ground'));
  const hasRock = picked.some(m => typesOf(m).includes('rock'));
  console.log('  推荐含水系:', hasWater ? '✅' : '❌', '| 地面:', hasGround ? '✅' : '—', '| 岩石:', hasRock ? '✅' : '—');
  console.log('  推荐:', picked.map(m => species[m.id][0] + m.level).join(' / '));

  // 3) 首领战时不应把实时战斗当作沿途
  const bossSave = mkSave({ trainer: 'Lévy et Tatia', kind: 'gym', enemies: [{ id: 344, level: cap, hp: 100 }] });
  const f2 = fightsFor(bossSave, CH);
  const bossTrash = f2.some(f => f.trash && f.live);
  console.log('  首领战不误判为沿途:', bossTrash ? '❌' : '✅');
}
`;
  fs.writeFileSync(p, s, 'utf8');
  console.log('测试已追加');
} else {
  console.log('已有测试');
}
