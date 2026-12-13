// 从模板里抽出 buildFights / scoreOf / recommend 三个纯函数，对全部 102 章做静态审查
import fs from 'node:fs';

const DATA = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const src = fs.readFileSync('stage_template.js', 'utf8');
const a = src.indexOf('// ---------- 关卡 ----------');
const b = src.indexOf('// ---------- 写入 / 自动 ----------');
const block = src.slice(a, b).replace(/^\/\/ -+ .* -+$/gm, '');

const species = {};
for (const p of DATA.POKEDEX) {
  const best = new Map();
  for (const [, k] of p.learn || []) {
    const m = DATA.MOVES[k];
    if (!m || m.cat === 'status' || !m.power) continue;
    const cur = best.get(m.type);
    if (!cur || m.power > cur[1]) best.set(m.type, [m.type, m.power, m.cat === 'spec' ? 1 : 0]);
  }
  const moves = [...best.values()].sort((x, y) => y[1] - x[1]).slice(0, 6);
  const s = p.stats;
  species[p.id] = [p.name, p.types, moves, [s.hp, s.atk, s.def, s.spa, s.spd, s.spe]];
}
const chart = {};
for (const [atk, row] of Object.entries(DATA.TYPE_CHART)) {
  const o = {};
  for (const [d, v] of Object.entries(row)) if (v !== 1) o[d] = v;
  if (Object.keys(o).length) chart[atk] = o;
}
const chapters = {};
const ENR = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));
for (const c of ENR.chapters) {
  const g = c.gym;
  chapters[c.idx] = { n: c.name, r: c.region, ir: c.inRegion, cap: c.cap, cn: null, league: !!c.league,
    b: g ? [g.leader, g.type] : null, badge: g ? (g.badge || null) : null, t: g ? (g.team || null) : null };
}


const famParent = new Map();
const famFind = x => { let i = x; while (famParent.has(i) && famParent.get(i) !== i) i = famParent.get(i); return i; };
for (const [from, arr] of Object.entries(DATA.EVOLUTIONS || {})) {
  const f = Number(from);
  for (const e of arr || []) {
    const to = Number(e.to);
    const p1 = famFind(f), p2 = famFind(to);
    if (p1 !== p2) famParent.set(Math.max(p1, p2), Math.min(p1, p2));
  }
}
const fam = {};
for (const p of DATA.POKEDEX) { const r = famFind(p.id); if (r !== p.id) fam[p.id] = r; }

// 直接读构建产物里的 DATA，保证测试的就是发布的数据
const BUILT = fs.readFileSync('pokecatch-stage.user.js', 'utf8');
const BDATA = JSON.parse(BUILT.match(/const DATA = (\{[\s\S]*?\});\r?\n/)[1]);
const trashPool = BDATA.trashPool || {};
const trashUnknown = BDATA.trashUnknown || {};
const cfg = BDATA.cfg || {};
const needFights = BDATA.needFights || {};

const eff = (atk, defs) => defs.reduce((m, t) => m * (chart[atk]?.[t] ?? 1), 1);
const ctx = { species, chapters, chart, eff, Math, Number, Object, Set, Array, Map, JSON };
const fn = new Function('species', 'chapters', 'chart', 'eff', 'fam', 'trashPool', 'trashUnknown', 'needFights', 'cfg',
  block + '\nreturn { buildFights, scoreOf, recommend };');
const { buildFights, recommend } = fn(species, chapters, chart, eff, fam, trashPool, trashUnknown, needFights, cfg);

// 合成一个 box：每 15 级一档，覆盖各地属性
const TYPES_SAMPLE = [3, 6, 9, 65, 68, 94, 143, 149, 130, 76, 82, 181, 212, 230, 248, 282, 376, 445];
const box = [];
let uid = 0;
for (const id of TYPES_SAMPLE) for (const lv of [20, 45, 70, 100]) box.push({ uid: 'u' + (++uid), id, level: lv, reg: cur => 0 });

let noBoss = [], emptyPool = [], shortPick = [], restrictedTrue = [], errors = [];
let openAllCount = 0, restrictedCount = 0;

for (let ch = 1; ch <= 102; ch++) {
  const c = chapters[ch];
  if (!c) { errors.push(`第${ch}章 缺数据`); continue; }
  let fights;
  try { fights = buildFights(ch); } catch (e) { errors.push(`第${ch}章 buildFights 异常: ${e.message}`); continue; }
  if (!fights.length) { noBoss.push(ch); continue; }
  // 合成 box 按章节地区打标签
  const fakeSave = { mons: box.map(m => ({ ...m, reg: ch <= 14 ? 'kanto' : c.r })), team: [], adv: { unlocked: ch, badges: [] } };
  let rec;
  try { rec = recommend(fakeSave, fights, ch); } catch (e) { errors.push(`第${ch}章 recommend 异常: ${e.message}`); continue; }
  if (!rec.poolSize) emptyPool.push(ch);
  if (rec.picked.length < 6) shortPick.push(`${ch}(${rec.picked.length})`);
  rec.restricted ? restrictedCount++ : null;
  if (rec.openAll) openAllCount++;
}

const leagues = {};
for (const k of Object.keys(chapters)) {
  const c = chapters[k];
  if (c.league) (leagues[c.r] = leagues[c.r] || []).push(Number(k));
}
console.log('=== 全 102 章静态审查 ===');
console.log('章节总数:', Object.keys(chapters).length);
console.log('无固定首领的章节（路线关，面板会提示）:', noBoss.length, '章 →', noBoss.join(','));
console.log('候选池为空的章节:', emptyPool.length ? emptyPool.join(',') : '无');
console.log('凑不满 6 只的章节:', shortPick.length ? shortPick.slice(0, 12).join(',') : '无');
console.log('计算异常:', errors.length ? errors : '无');
console.log('\n联盟区块（每区应有且仅有一组，且连续）:');
for (const [r, arr] of Object.entries(leagues)) {
  console.log(`  ${r}: 第 ${Math.min(...arr)}-${Math.max(...arr)} 章 (${arr.length} 场)`);
}
console.log('\n地区开放规则验证:');
const expect = (ch) => {
  const c = chapters[ch];
  const last = Math.max(...(leagues[c.r] || [0]));
  return ch > last;
};
for (const ch of [1, 10, 15, 23, 26, 30, 31, 40, 60, 102]) {
  const c = chapters[ch], f = buildFights(ch);
  if (!f.length) { console.log(`  第${ch}章 ${c.r} 路线关，跳过`); continue; }
  const fake = { mons: box.map(m => ({ ...m, reg: c.r })), team: [], adv: { unlocked: ch, badges: [] } };
  const r = recommend(fake, f, ch);
  const ok = (r.openAll === expect(ch)) ? '✅' : '❌';
  console.log(`  第${ch}章 ${c.r} cap${c.cap}: openAll=${r.openAll} 期望=${expect(ch)} ${ok}`);
}

// ---- 回归测试：地区锁定（这是反复出问题的地方）----
console.log('\n=== 地区锁定回归测试 ===');
const cases = [
  { ch: 32, region: 'hoenn', local: 5,  desc: '刚到丰缘，本地只有 5 只' },
  { ch: 32, region: 'hoenn', local: 12, desc: '丰缘中期，本地 12 只' },
  { ch: 15, region: 'johto', local: 3,  desc: '刚到城都，本地只有 3 只' },
  { ch: 31, region: 'johto', local: 8,  desc: '白银山（城都联盟已通关）' },
];
for (const c of cases) {
  const f = buildFights(c.ch);
  if (!f.length) { console.log(`  第${c.ch}章 无首领，跳过`); continue; }
  const localIds = [255, 258, 252, 261, 263, 265, 266, 267, 270, 273, 276, 278];
  const mons = [];
  let uid = 0;
  for (let i = 0; i < c.local; i++) mons.push({ uid: 'L' + (++uid), id: localIds[i % localIds.length], level: 10 + i, reg: c.region });
  for (const id of [3, 6, 9, 143, 149]) mons.push({ uid: 'K' + (++uid), id, level: 100, reg: 'kanto' });
  for (const id of [154, 157, 160, 248]) mons.push({ uid: 'J' + (++uid), id, level: 100, reg: 'johto' });
  const rec = recommend({ mons, team: [], adv: { unlocked: c.ch, badges: [] } }, f, c.ch);
  const byUid = new Map(mons.map(m => [m.uid, m]));
  const foreign = rec.picked.filter(p => byUid.get(p.m.uid).reg !== c.region).length;
  const ok = rec.openAll || foreign === 0;
  console.log(`  ${c.desc.padEnd(22)} 第${c.ch}章 openAll=${String(rec.openAll).padEnd(5)} 选出 ${rec.picked.length} 只，非本地区 ${foreign} 只 ${ok ? '✅' : '❌ 越界！'}`);
}



// ---- 进化家族去重：同一条进化链不能同时上 ----
console.log('\n=== 进化家族去重回归测试 ===');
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
