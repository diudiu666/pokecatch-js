// 联盟多连战 + 首领战过滤 的回归测试
import fs from 'node:fs';

const DATA = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const ENR = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));

// 数据统一取构建产物（BDATA），避免测试脚本自带一套旧格式
// 直接读构建产物里的 DATA，保证测试的就是发布的数据
const BUILT = fs.readFileSync('pokecatch-stage.user.js', 'utf8');
const BDATA = JSON.parse(BUILT.match(/const DATA = (\{[\s\S]*?\});\r?\n/)[1]);
const trashPool = BDATA.trashPool || {};
const trashUnknown = BDATA.trashUnknown || {};
const cfg = BDATA.cfg || {};
const species = BDATA.species;
const chart = BDATA.chart;
const chapters = BDATA.chapters;
const fam = BDATA.fam;
const famParent = null;
const needFights = BDATA.needFights || {};

const eff = (atk, defs) => defs.reduce((m, t) => m * (chart[atk]?.[t] ?? 1), 1);

const src = fs.readFileSync('stage_template.js', 'utf8');
const a = src.indexOf('// ---------- 关卡 ----------');
const b = src.indexOf('// ---------- 写入 / 自动 ----------');
const block = src.slice(a, b).replace(/^\/\/ -+ .* -+$/gm, '');
const fn = new Function('species', 'chapters', 'chart', 'eff', 'fam', 'trashPool', 'trashUnknown', 'needFights', 'cfg', 'MV', 'LEARN', 'routeMix', 'routeN', 'routeCls',
  block + '\nreturn { buildFights, recommend, liveFight, leagueBlock, trashWeight, trashFight, fightsFor };');
const { buildFights, recommend, liveFight, leagueBlock, trashWeight, fightsFor } = fn(species, chapters, chart, eff, fam, trashPool, trashUnknown, needFights, cfg, BDATA.mv || {}, BDATA.learn || {}, BDATA.routeMix || {}, BDATA.routeN || {}, BDATA.routeCls || {});

console.log('=== 联盟多连战识别 ===');
const expect = { kanto: [10, 14], johto: [26, 30], hoenn: [44, 48], sinnoh: [61, 65], unova: [78, 83], kalos: [97, 101] };
for (const [reg, [s, e]] of Object.entries(expect)) {
  const blk = leagueBlock(s);
  const fights = buildFights(s);
  const names = fights.map(f => f.who);
  console.log(`  ${reg}: 起始章 ${s} → 战斗数 ${fights.length} (期望 ${e - s + 1}) ${fights.length === e - s + 1 ? '✅' : '❌'}`);
  console.log(`     首领: ${names.join(' / ')}`);
}
console.log('\n=== 非联盟章 ===');
for (const ch of [38, 32, 90]) {
  const f = buildFights(ch);
  console.log(`  第${ch}章 ${chapters[ch].n}: 战斗数 ${f.length} ${f.length === 1 ? '✅' : '❌'} 首领 ${f.map(x => x.who).join(',')}`);
}

console.log('\n=== 首领战过滤（小怪不该触发换阵）===');
const mkSave = (trainer) => ({
  mons: [], team: [], adv: { chapter: 38, unlocked: 38, badges: [], battle: { kind: 'trainer', trainer, enemies: [{ id: 279, level: 47, hp: 100 }] } },
});
const bossName = buildFights(38)[0].who;
console.log('  第38章首领名:', bossName);
for (const tr of ['游泳选手 Tom', bossName]) {
  const r = liveFight(mkSave(tr), 38);
  console.log(`  trainer="${tr}" → ${r ? '按实时对手' : '回落章节首领'} ${tr === bossName ? (r ? '✅' : '❌') : (r ? '❌ 不该触发' : '✅')}`);
}

// ---- 沿途权重：等级到上限且仍反复掉线时自动上调 ----
console.log('\n=== trashWeight 回归 ===');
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

// ---- 实时沿途目标：非首领战斗必须进入评估，且能拉入克制属性 ----
console.log('\n=== 实时沿途目标 回归 ===');
{
  const CH = 40;
  const ADV = CH - 1;
  const cap = chapters[CH].cap;
  // 造一个到上限、沿途掉 6 次的存档
  const team = ['a','b','c','d','e','f'];
  const base = team.map((uid, i) => ({ uid, id: [287, 214, 111, 331, 252, 81][i], level: cap }));
  // 箱子里补几只水系候选，才能验证「会不会上水系」
  const waterMons = [{ uid: 'w1', id: 320, level: cap }, { uid: 'w2', id: 130, level: cap }, { uid: 'w3', id: 279, level: cap }];
  const mkSave = (battle) => ({ team: team.slice(), mons: base.map(m => ({ ...m })).concat(waterMons.map(m => ({ ...m }))), adv: { chapter: ADV, deaths: { [ADV]: 6 }, gyms: {}, battle } });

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



// ---- 招式选择：控制招必须保留，弱招被淘汰 ----
console.log('\n=== 招式选择回归 ===');
{
  const moves = id => (species[id] ? species[id][2] : []);
  const hasStatus = (id, st) => moves(id).some(m => m[4] === st);
  const bestPower = id => Math.max(0, ...moves(id).map(m => m[2] || 0));

  const cases = [
    ['妙蛙花(3) 带睡眠', hasStatus(3, 'sleep'), true],
    ['三合一磁怪(82) 带麻痹', hasStatus(82, 'paralysis'), true],
    ['巨沼怪(260) 带混乱', hasStatus(260, 'confusion'), true],
    ['耿鬼(94) 有高威力招', bestPower(94) >= 80, true],
  ];
  for (const [name, got, want] of cases) {
    console.log('  ' + name.padEnd(22) + (got === want ? '✅' : '❌') + '  (实际 ' + got + ')');
  }

  // 同一属性不应出现两招（覆盖优先）
  let dupTypes = 0;
  for (const id of [3, 82, 260, 94, 130, 254]) {
    const types = moves(id).filter(m => m[2] > 0).map(m => m[1]);
    if (types.length !== new Set(types).size) dupTypes++;
  }
  console.log('  同属性重复的精灵数: ' + dupTypes + (dupTypes === 0 ? ' ✅' : ' ❌'));

  // 控制招数量不超过 2
  let tooMany = 0;
  for (const id of [3, 82, 260, 94, 130, 254]) {
    const n = moves(id).filter(m => m[4] && !m[2]).length;
    if (n > 2) tooMany++;
  }
  console.log('  纯控制招超过 2 个的精灵数: ' + tooMany + (tooMany === 0 ? ' ✅' : ' ❌'));
}
