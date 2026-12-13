const fs = require('fs');
const p = 'D:/workspaces/pokecatch/test_boss.mjs';
let s = fs.readFileSync(p, 'utf8');

if (!s.includes('trashWeight 回归')) {
  s = s.replace("return { buildFights, recommend, liveFight, leagueBlock };",
                "return { buildFights, recommend, liveFight, leagueBlock, trashWeight, trashFight };");
  s = s.replace("const { buildFights, liveFight, leagueBlock } = fn(species, chapters, chart, eff, fam, trash, repOfType);",
                "const { buildFights, liveFight, leagueBlock, trashWeight } = fn(species, chapters, chart, eff, fam, trash, repOfType);");

  s += `
// ---- 沿途权重：等级到上限且仍反复掉线时自动上调 ----
console.log('\\n=== trashWeight 回归 ===');
{
  const CH = 40;            // 1-based 章节
  const ADV = CH - 1;       // 存档里是 0-based
  const cap = chapters[CH].cap;
  const mkSave = (teamLv, deaths, gymLoss) => ({
    team: ['a','b','c','d','e','f'],
    mons: ['a','b','c','d','e','f'].map(uid => ({ uid, id: 76, level: teamLv })),
    adv: { chapter: ADV, deaths: { [ADV]: deaths }, gyms: gymLoss ? { [ADV]: { g1: { l: gymLoss } } } : {} },
  });
  const cases = [
    ['等级未到上限, 掉5次', mkSave(cap - 10, 5, 0), 0.35],
    ['等级到上限, 掉0次',  mkSave(cap, 0, 0), 0.35],
    ['等级到上限, 掉2次',  mkSave(cap, 2, 0), 0.35],
    ['等级到上限, 掉3次',  mkSave(cap, 3, 0), 0.65],
    ['等级到上限, 掉5次',  mkSave(cap, 5, 0), 1.0],
    ['等级到上限, 掉7次',  mkSave(cap, 7, 0), 1.0],
    ['等级到上限, 5次全是道馆', mkSave(cap, 5, 5), 0.35],
    ['等级到上限, 道馆2次+沿途3次', mkSave(cap, 5, 2), 0.65],
  ];
  for (const [name, save, expect] of cases) {
    const r = trashWeight(save, CH);
    const ok = Math.abs(r.w - expect) < 1e-9;
    console.log('  ' + name.padEnd(24) + ' w=' + r.w + ' (期望 ' + expect + ') ' + (ok ? '✅' : '❌') + '  ' + r.why);
  }
}
`;
  fs.writeFileSync(p, s, 'utf8');
  console.log('测试已追加');
} else {
  console.log('已有测试');
}
