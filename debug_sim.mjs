import fs from 'node:fs';

const DATA = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const BUILT = fs.readFileSync('pokecatch-stage.user.js', 'utf8');
const B = JSON.parse(BUILT.match(/const DATA = (\{[\s\S]*?\});\r?\n/)[1]);
const species = B.species, chapters = B.chapters, chart = B.chart, fam = B.fam;
const trashPool = B.trashPool, trashUnknown = B.trashUnknown, needFights = B.needFights, cfg = B.cfg;

const eff = (atk, defs) => defs.reduce((m, t) => m * (chart[atk]?.[t] ?? 1), 1);
const src = fs.readFileSync('stage_template.js', 'utf8');
const a = src.indexOf('// ---------- 关卡 ----------');
const b = src.indexOf('// ---------- 写入 / 自动 ----------');
const block = src.slice(a, b).replace(/^\/\/ -+ .* -+$/gm, '');
const fn = new Function('species', 'chapters', 'chart', 'eff', 'fam', 'trashPool', 'trashUnknown', 'needFights', 'cfg', 'MV', 'LEARN', 'routeMix', 'routeN', 'routeCls',
  block + '\nreturn { simulate, winRate, statusEffect, controlOf, bestMoveOf, dmgOf, maxHpOf, statOf, statMult };');
const M = fn(species, chapters, chart, eff, fam, trashPool, trashUnknown, needFights, cfg, BDATA.mv || {}, BDATA.learn || {}, BDATA.routeMix || {}, BDATA.routeN || {}, BDATA.routeCls || {});

const mine = [{ id: 260, level: 72 }, { id: 82, level: 72 }];
const foes = [{ id: 73, lv: 70, sp: species[73] }, { id: 73, lv: 70, sp: species[73] }];

console.log('maxHp 巨沼怪72 =', M.maxHpOf(species[260][3][0], 72, M.statMult({ id: 260, level: 72 }), 1));
console.log('statusEffect(巨沼怪) =', JSON.stringify(M.statusEffect(260)));
console.log('statusEffect(毒刺水母70) =', JSON.stringify(M.statusEffect(73)));
console.log('bestMoveOf(巨沼怪 vs 水) =', JSON.stringify(M.bestMoveOf(260, ['water'])));
console.log('dmg 巨沼怪→水 =', M.dmgOf(260, 72, 73, 70, 1, 1, 1));
console.log('winRate =', M.winRate(mine, foes, null));
