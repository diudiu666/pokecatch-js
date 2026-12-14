import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const enr = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));
const zh = JSON.parse(fs.readFileSync('i18n_zh.json', 'utf8'));
const ENC = JSON.parse(fs.readFileSync('encounters_full.json', 'utf8'));
const MOVES = d.MOVES;
const MOVE_STATUS = JSON.parse(fs.readFileSync('move_status.json', 'utf8'));  // 招式 -> [状态, 触发率]（来自游戏代码）
const STATUS_RANK = { sleep: 6, paralysis: 5, freeze: 4, confusion: 3, tri: 3, poison: 2, burn: 1 };

// 每只精灵：每个属性只留最强的那招（威力、物理/特殊）
function movesOf(p) {
  const STAB = p.types || [];
  const all = new Map();   // key -> move（同一招只保留一条，同时带威力和状态）
  for (const [, key] of p.learn || []) {
    const m = MOVES[key];
    if (!m) continue;
    const st = MOVE_STATUS[key];
    const status = st && st[0] && (st[1] || 0) >= 10 ? st[0] : null;
    const chance = status ? (st[1] || 0) : 0;
    const isSpec = m.cat === 'spec' ? 1 : 0;
    const power = m.cat === 'status' ? 0 : (m.power || 0);
    all.set(key, { key, type: m.type, power, isSpec, status, chance, acc: m.acc ?? 100,
      score: power * (STAB.includes(m.type) ? 1.5 : 1) * ((m.acc ?? 100) / 100) });
  }

  const picked = [];
  const usedKey = new Set();

  // 1) 控制招：状态越强越优先，其次触发率（带伤害的控制招一并保留威力）
  const ctrl = [...all.values()]
    .filter(m => m.status && m.chance >= 30)
    .sort((a, b) => (STATUS_RANK[b.status] || 0) - (STATUS_RANK[a.status] || 0) || b.chance - a.chance);
  const ctrlType = new Set();
  for (const m of ctrl) {
    if (picked.length >= 2) break;              // 最多两个控制位
    if (usedKey.has(m.key) || ctrlType.has(m.type)) continue;   // 同属性只留一个
    picked.push(m); usedKey.add(m.key); ctrlType.add(m.type);
  }

  // 2) 伤害招：每个属性保留最强的一招，威力 < 40 的先不用
  const dmg = [...all.values()].filter(m => m.power > 0 && !usedKey.has(m.key));
  const byType = new Map();
  for (const m of dmg.sort((a, b) => b.score - a.score)) {
    if (!byType.has(m.type)) byType.set(m.type, m);
  }
  const strong = [...byType.values()].filter(m => m.power >= 40).sort((a, b) => b.score - a.score);
  const pickedTypes = new Set(picked.map(m => m.type));
  for (const m of strong) {
    if (picked.length >= 6) break;
    if (usedKey.has(m.key) || pickedTypes.has(m.type)) continue;   // 该属性已有招式就跳过
    picked.push(m); usedKey.add(m.key); pickedTypes.add(m.type);
  }

  // 3) 还不够 6 个：用剩下的伤害招补（同属性不再重复）
  if (picked.length < 6) {
    const haveType = new Set(picked.map(m => m.type));
    for (const m of dmg.sort((a, b) => b.score - a.score)) {
      if (picked.length >= 6) break;
      if (usedKey.has(m.key) || haveType.has(m.type)) continue;
      picked.push(m); usedKey.add(m.key); haveType.add(m.type);
    }
  }
  return picked.slice(0, 6).map(m => [m.key, m.type, m.power, m.isSpec, m.status, m.chance]);
}

// 招式表（运行时重建「这只精灵此刻能用的招」用）：key -> [type, power, isSpec, status, chance]
const mvTab = {};
for (const [key, m] of Object.entries(MOVES)) {
  if (!m || !m.type) continue;
  const st = MOVE_STATUS[key];
  const status = st && st[0] && (st[1] || 0) >= 10 ? st[0] : null;
  mvTab[key] = [m.type, m.cat === 'status' ? 0 : (m.power || 0), m.cat === 'spec' ? 1 : 0, status, status ? (st[1] || 0) : 0, m.acc == null ? 100 : m.acc];
}
// 每只精灵的升级学习表（游戏 POKEDEX.learn）：[[等级, 招式key], ...]
const learn = {};
for (const p of d.POKEDEX) {
  learn[p.id] = (p.learn || []).filter(([, k]) => mvTab[k]).map(([l, k]) => [l, k]);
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
  DOT_TURNS: 5,
  PARA_TURNS: 3,
  FULL_PARA_CHANCE: d.CONFIG.FULL_PARA_CHANCE ?? 0.25,
  THAW_CHANCE: d.CONFIG.THAW_CHANCE ?? 0.2,
};

const json = JSON.stringify({ species, chapters, chart, fam, trashPool, trashUnknown, needFights, cfg, mv: mvTab, learn });
console.log('payload bytes:', json.length);
console.log('有沿途池的章节:', Object.keys(trashPool).length, '| 含未知职业的章节:', Object.keys(trashUnknown).length);
const tpl = fs.readFileSync('stage_template.js', 'utf8');
const out = tpl.replace('/*__DATA__*/', json);
fs.writeFileSync('pokecatch-stage.user.js', out, 'utf8');
console.log('written:', out.length, 'bytes');
