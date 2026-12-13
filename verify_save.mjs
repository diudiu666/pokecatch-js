// 用真实存档离线跑插件里的 recommend，和面板显示比对（不依赖截图）
import fs from 'node:fs';

const DATA = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const LIVE = 'live_save.json'
const SAVE = JSON.parse(fs.readFileSync(fs.existsSync(LIVE) ? LIVE : 'save.json', 'utf8'));
const ENR = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));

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
for (const c of ENR.chapters) {
  const g = c.gym;
  chapters[c.idx] = { n: c.name, r: c.region, ir: c.inRegion, cap: c.cap, cn: null, league: !!c.league,
    b: g ? [g.leader, g.type] : null, badge: g ? (g.badge || null) : null, t: g ? (g.team || null) : null };
}
const famParent = new Map();
const famFind = x => { let i = x; while (famParent.has(i) && famParent.get(i) !== i) i = famParent.get(i); return i; };
for (const [from, arr] of Object.entries(DATA.EVOLUTIONS || {})) {
  for (const e of arr || []) {
    const p1 = famFind(Number(from)), p2 = famFind(Number(e.to));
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

const src = fs.readFileSync('stage_template.js', 'utf8');
const a = src.indexOf('// ---------- 关卡 ----------');
const b = src.indexOf('// ---------- 写入 / 自动 ----------');
const block = src.slice(a, b).replace(/^\/\/ -+ .* -+$/gm, '');

const fn = new Function('species', 'chapters', 'chart', 'eff', 'fam', 'trashPool', 'trashUnknown', 'needFights', 'cfg',
  block + '\nreturn { buildFights, recommend, winRate, liveFight, fightsFor, trashFight };');
const { buildFights, recommend, winRate, liveFight, fightsFor, trashFight } = fn(species, chapters, chart, eff, fam, trashPool, trashUnknown, needFights, cfg);

const ch = SAVE.adv.chapter + 1;   // 存档里是 0 基
// 直接用插件自己的 liveFight：只有首领战才按实时敌人，小怪一律回落到章节首领
const live = liveFight(SAVE, ch);
const fights = fightsFor(SAVE, ch);
const rec = recommend(SAVE, fights, ch);
const name = id => (species[id] ? species[id][0] : id);
const cur = (SAVE.team || []).map(u => SAVE.mons.find(m => m.uid === u)).filter(Boolean);

console.log('=== 存档实况 ===');
const REGION_CN = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
const chName = (i) => (REGION_CN[chapters[i].r] || chapters[i].r) + '第' + (chapters[i].ir != null ? chapters[i].ir : '?') + '章';
console.log('章节:', chName(ch), '|', chapters[ch].n, '| 上限:', chapters[ch].cap);
console.log('当前队伍:', cur.map(m => `${name(m.id)}${m.level}`).join(' / '));
console.log('候选池:', rec.poolSize, '| openAll:', rec.openAll, '| 仅本地区:', rec.restricted);

// 目标是谁（完全来自存档 + 代码）
const bt = SAVE.adv && SAVE.adv.battle;
if (bt && bt.trainer) {
  const foes = (bt.enemies || []).filter(e => e && e.hp > 0).map(e => `${name(e.id)}${e.level}`);
  console.log('\n=== 当前战斗 ===');
  console.log('\t' + bt.trainer, '| kind=' + bt.kind, '| league=' + !!bt.league, '| 敌方:', foes.join(' / ') || '(已清)');
  console.log('\t判定:', live ? '首领战 → 按实时对手' : '非首领 → 忽略，按章节首领');
}
console.log('\n=== 目标首领 ===');
fights.forEach(f => console.log('\t' + (f.who || (f.trash ? '沿途' : '?')) + ' · ' + f.name + ' · 权重 ' + (f.w || 1) + (f.why ? ' (' + f.why + ')' : '') + ' · 上限 ' + f.cap +
  ' · ' + f.foes.map(x => (name(x.id) + x.lv)).join(' / ')));

const picked = rec.picked.map(p => p.m);
console.log('\n=== 离线推荐 ===');
console.log('推荐六人:', picked.map(m => `${name(m.id)}${m.level}`).join(' / '));

const curIds = new Set(cur.map(m => m.uid));
const pickIds = new Set(picked.map(m => m.uid));
const out = cur.filter(m => !pickIds.has(m.uid)).map(m => `${name(m.id)}${m.level}`);
const inn = picked.filter(m => !curIds.has(m.uid)).map(m => `${name(m.id)}${m.level}`);
console.log('换下:', out.join('、') || '无');
console.log('换上:', inn.join('、') || '无');

const wr = winRate(picked.map(m => ({ id: m.id, level: m.level })), fights[0].foes, SAVE);
console.log('预计胜率:', wr + '%');
console.log('续航:', rec.survival + ' 场 / 本段需 ' + rec.need + ' 场' + (rec.survival >= rec.need ? ' ✅' : ' ⚠'));

// 家族检查
const famOf = id => (fam && fam[id]) || id;
const fams = picked.map(m => famOf(m.id));
console.log('推荐队伍家族:', fams.join(','), '| 同家族重复:', fams.length !== new Set(fams).size ? '❌' : '✅ 无');









