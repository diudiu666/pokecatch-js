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

// ---------- 形态种（form species）----------
// 游戏 POKEDEX 里不止 721 种：KALOS.forms(52) + KALOS.megas(50) + FORMS.LIST(56) + UNOWN 字母(27)。
// 存档里出现的就是这些 id（如野蛮鲈鱼-蓝条纹 55001、未知图腾 20101）。它们不在 POKEDEX 里，
// 之前 nameOf 找不到就回退成 "55001" 这种数字串。这里给它们补 species 条目（类型/种族值/学习表从 base 继承）。
const FORMS_ALL = [];
for (const f of (d.KALOS?.forms || [])) FORMS_ALL.push(f);
for (const f of (d.KALOS?.megas || [])) FORMS_ALL.push(f);
for (const f of (d.FORMS_LIST || [])) FORMS_ALL.push(f);
const UNOWN_LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '!', '?'];
for (let i = 0; i < 27; i++) FORMS_ALL.push({ id: 20101 + i, base: 201, form: UNOWN_LETTERS[i] });
const seenForm = new Set();
for (const f of FORMS_ALL) {
  if (!f || !f.id || seenForm.has(f.id) || species[f.id]) continue;
  seenForm.add(f.id);
  const base = d.POKEDEX.find(p => p.id === f.base);
  if (!base) continue;
  const st = f.stats || base.stats;
  const nm = base.name;                       // 中文名取 base（zh.pokemon[base]）
  const zhBase = (zh.pokemon[String(f.base)] || [nm])[0];
  const fname = f.form || '';
  const fzh = zh.formZh && zh.formZh[fname] ? zh.formZh[fname] : fname;
  const label = zhBase ? (fzh ? zhBase + '（' + fzh + '）' : zhBase) : nm;
  species[f.id] = [label, f.types || base.types, movesOf(base), [st.hp, st.atk, st.def, st.spa, st.spd, st.spe]];
  learn[f.id] = learn[base.id] || [];
}
console.log('补形态种:', seenForm.size, '（总 species', Object.keys(species).length, '）');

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
for (const f of FORMS_ALL) { if (f && f.id && f.base != null) fam[f.id] = fam[f.base] ?? f.base; }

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


// ---------- 完整沿途模型 ----------
// 每章的 route 步：trainers = 训练家数量，classes = 该路段职业，areas = 遇敌区域。
// 职业 → 允许属性（CLASS_TYPES）；训练家从区域池里按权重抽，再按职业属性过滤。
// 这样能得到「这一章沿途到底会出现哪些精灵、多大概率」，而不是拿一整章的池子瞎平均。
const CT = d.STORY.CLASS_TYPES || {};
const SPEC_TYPES = {};
for (const p of d.POKEDEX) SPEC_TYPES[p.id] = p.types || [];
// 遇敌表里只有「区域」级的 key（xxx-area），而 STORY 的 route 步常引用具体楼层（xxx-1f / xxx-b1f）。
// 这里按「从右往左砍掉楼层/方位，再补 -area」逐级回退，尽量把楼层映射到它所属的区域池。
const ENCD_ALL = ENC || d.ENCOUNTERS || {};
// 遇敌表的 key 分「带前缀」（dppt:xxx-area）和「不带前缀」两种，建个别名表统一处理
const ENC_ALIAS = (() => {
  const m = {};
  for (const k of Object.keys(ENCD_ALL)) m[k.replace(/^[a-z0-9]+:/, '')] = ENCD_ALL[k];
  return m;
})();
function encRowsOf(area) {
  const a = String(area || '');
  const bare = a.replace(/^[a-z0-9]+:/, '');
  if (ENCD_ALL[a]) return ENCD_ALL[a];
  if (ENC_ALIAS[bare]) return ENC_ALIAS[bare];
  const parts = bare.split('-');
  for (let i = parts.length; i >= 1; i--) {
    const k = parts.slice(0, i).join('-') + '-area';
    if (ENC_ALIAS[k]) return ENC_ALIAS[k];
    if (ENCD_ALL[k]) return ENCD_ALL[k];
  }
  return [];
}
function areaPool(areas) {
  const acc = new Map();
  for (const a of areas || []) {
    for (const e of encRowsOf(a)) {
      const id = e[0], w = e[3] || 1;
      if (!SPEC_TYPES[id]) continue;
      acc.set(id, (acc.get(id) || 0) + w);
    }
  }
  return acc;
}
const normTypes = v => (v ? (Array.isArray(v) ? v : String(v).split('/')) : null);
const routeMix = {};      // 章 → [[物种, 概率], ...]（前 14）
const routeN = {};        // 章 → 沿途训练家总数
const routeCls = {};      // 章 → [[职业, 场数, [属性...]], ...]（展示用）
d.STORY.CHAPTERS.forEach((c, i) => {
  const ch = i + 1;
  let totalN = 0;
  const acc = new Map();
  const clsAcc = new Map();
  for (const st of (c.steps || [])) {
    if (st.kind !== 'route' || !(st.trainers > 0)) continue;
    const n = st.trainers;
    totalN += n;
    const pool = areaPool(st.areas);
    if (!pool.size) continue;
    const classes = (st.classes || []).filter(Boolean);
    const clsP = classes.length ? 1 / classes.length : 1;
    const parts = classes.length ? classes.map(cl => ({ cl, ty: normTypes(CT[cl]), ents: [...pool.entries()] }))
      : [{ cl: '', ty: null, ents: [...pool.entries()] }];
    for (const pt of parts) {
      const ents = pt.ty ? pt.ents.filter(([id]) => (SPEC_TYPES[id] || []).some(t => pt.ty.indexOf(t) >= 0)) : pt.ents;
      const sum = ents.reduce((x, e) => x + e[1], 0) || 1;
      for (const [id, w] of ents) acc.set(id, (acc.get(id) || 0) + n * clsP * (w / sum));
      if (pt.cl) {
        const key = pt.cl;
        const cur = clsAcc.get(key) || { n: 0, ty: pt.ty || [] };
        cur.n += n * clsP;
        clsAcc.set(key, cur);
      }
    }
  }
  if (totalN && acc.size) {
    const sum = [...acc.values()].reduce((a, b) => a + b, 0) || 1;
    routeMix[ch] = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14)
      .map(e => [e[0], Math.round(e[1] / sum * 1000) / 1000]);
    routeN[ch] = totalN;
    routeCls[ch] = [...clsAcc.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 6)
      .map(e => [e[0], Math.round(e[1].n * 10) / 10, e[1].ty]);
  }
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

const json = JSON.stringify({ species, chapters, chart, fam, trashPool, trashUnknown, needFights, cfg, mv: mvTab, learn, routeMix, routeN, routeCls });
console.log('payload bytes:', json.length);
console.log('有沿途池的章节:', Object.keys(trashPool).length, '| 含未知职业的章节:', Object.keys(trashUnknown).length, '| 沿途模型章节:', Object.keys(routeMix).length);
const tpl = fs.readFileSync('stage_template.js', 'utf8');
const out = tpl.replace('/*__DATA__*/', json);
fs.writeFileSync('pokecatch-stage.user.js', out, 'utf8');
console.log('written:', out.length, 'bytes');
