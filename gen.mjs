import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const enr = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));
const zh = JSON.parse(fs.readFileSync('i18n_zh.json', 'utf8'));
const ENC = JSON.parse(fs.readFileSync('encounters_full.json', 'utf8'));
const MOVES = d.MOVES;

// 每只精灵：每个属性只留最强的那招（威力、物理/特殊）
function movesOf(p) {
  const best = new Map();
  for (const [, k] of p.learn || []) {
    const m = MOVES[k];
    if (!m || m.cat === 'status' || !m.power) continue;
    const cur = best.get(m.type);
    if (!cur || m.power > cur[1]) best.set(m.type, [m.type, m.power, m.cat === 'spec' ? 1 : 0]);
  }
  return [...best.values()].sort((a, b) => b[1] - a[1]).slice(0, 6);
}

const species = {};
for (const p of d.POKEDEX) {
  const name = (zh.pokemon[String(p.id)] || [p.name])[0];
  const s = p.stats;
  species[p.id] = [name, p.types, movesOf(p), [s.hp, s.atk, s.def, s.spa, s.spd, s.spe]];
}

const CHAPTER_CN = {
  1: '灰色徽章', 2: '蓝色徽章', 3: '橙色徽章', 4: '彩虹徽章', 5: '粉红徽章',
  6: '金色徽章', 7: '深红徽章', 8: '绿色徽章', 9: '冠军之路', 10: '四天王·科拿',
  11: '四天王·希巴', 12: '四天王·菊子', 13: '四天王·渡', 14: '联盟冠军',
};
const chapters = {};
for (const c of enr.chapters) {
  const g = c.gym;
  chapters[c.idx] = {
    n: c.name, r: c.region, ir: c.inRegion, cap: c.cap, ace: c.ace, cn: CHAPTER_CN[c.idx] || null, league: !!c.league,
    b: g ? [g.leader, g.type] : null,
    badge: g ? (g.badge || null) : null,
    t: g ? (g.team || null) : null,
  };
}

const chart = {};
for (const [a, row] of Object.entries(d.TYPE_CHART)) {
  const o = {};
  for (const [df, v] of Object.entries(row)) if (v !== 1) o[df] = v;
  if (Object.keys(o).length) chart[a] = o;
}

// 进化家族根：与游戏 famHead 同义，同一进化链取最小 id 作根
const parent = new Map();
const findRoot = x => { let i = x; while (parent.has(i) && parent.get(i) !== i) i = parent.get(i); return i; };
for (const [from, arr] of Object.entries(d.EVOLUTIONS || {})) {
  const f = Number(from);
  for (const e of arr || []) {
    const to = Number(e.to);
    const a = findRoot(f), b = findRoot(to);
    if (a !== b) parent.set(Math.max(a, b), Math.min(a, b));
  }
}
const fam = {};
for (const p of d.POKEDEX) { const r = findRoot(p.id); if (r !== p.id) fam[p.id] = r; }

// ---------- 沿途训练家：复刻 Game.trainerFor 的取池方式 ----------
// 游戏逻辑：pool = 该区域遇敌池；若职业在 CLASS_TYPES 有属性，则按属性过滤该池；否则用整池。
const CLASS_TYPES = (d.STORY && d.STORY.CLASS_TYPES) || {};

function encountersOf(areas) {
  const pool = new Map(); // id -> weight
  for (const a of areas || []) {
    const rows = ENC[a] || ENC[a.replace(/^[a-z0-9]+:/, '')] || [];
    for (const r of rows) {
      const id = r[0], w = r[3] || 1;
      if (!species[id]) continue;
      pool.set(id, (pool.get(id) || 0) + w);
    }
  }
  return pool;
}

const trashPool = {};    // 每章：沿途训练家可能使用的物种（按权重排序，取前 N）
const trashUnknown = {}; // 没有属性数据的职业（记账，不猜）

d.STORY.CHAPTERS.forEach((c, i) => {
  const acc = new Map();
  const unknown = new Set();
  for (const s of c.steps || []) {
    if (s.kind !== 'route') continue;
    const areaPool = encountersOf(s.areas);
    if (!areaPool.size) continue;

    let allowed = null; // null = 不过滤
    const types = new Set();
    for (const cl of s.classes || []) {
      const ty = CLASS_TYPES[cl];
      if (ty && ty.length) ty.forEach(t => types.add(t));
      else if (s.classes && s.classes.length) unknown.add(cl);
    }
    if (types.size) allowed = types;

    for (const [id, w] of areaPool) {
      if (allowed) {
        const sp = species[id];
        if (!sp[1].some(t => allowed.has(t))) continue;
      }
      acc.set(id, (acc.get(id) || 0) + w);
    }
  }
  const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => id);
  if (top.length) trashPool[i + 1] = top;
  if (unknown.size) trashUnknown[i + 1] = [...unknown];
});


// 两次回复点之间最多的训练家战斗数（章节内的连续消耗要求）
const needFights = {};
d.STORY.CHAPTERS.forEach((c, i) => {
  let seg = 0, maxSeg = 0, heals = 0, total = 0;
  for (const s of c.steps || []) {
    if (s.kind === 'route') { seg += (s.trainers || 0); total += (s.trainers || 0); }
    else if (s.kind === 'trainer') { seg += 1; total += 1; }
    else if (s.kind === 'heal') { heals++; if (seg > maxSeg) maxSeg = seg; seg = 0; }
    else if (s.kind === 'gym') { if (seg > maxSeg) maxSeg = seg; seg = 0; }
  }
  if (seg > maxSeg) maxSeg = seg;
  needFights[i + 1] = { need: Math.max(1, maxSeg), total, heals };
});

const cfg = {
  GYM_DAMAGE: d.CONFIG.GYM_DAMAGE,
  HP_BOOST: d.CONFIG.HP_BOOST,
  LEVEL_GAP: d.CONFIG.LEVEL_GAP,
  LEGEND: d.CONFIG.LEGEND_ZONE,
};

const json = JSON.stringify({ species, chapters, chart, fam, trashPool, trashUnknown, needFights, cfg });
console.log('payload bytes:', json.length);
console.log('有沿途池的章节:', Object.keys(trashPool).length, '| 含未知职业的章节:', Object.keys(trashUnknown).length);
const tpl = fs.readFileSync('stage_template.js', 'utf8');
const out = tpl.replace('/*__DATA__*/', json);
fs.writeFileSync('pokecatch-stage.user.js', out, 'utf8');
console.log('written:', out.length, 'bytes');
