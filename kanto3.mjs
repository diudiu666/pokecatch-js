import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('D:/workspaces/pokecatch/data.json', 'utf8'));
const enr = JSON.parse(fs.readFileSync('D:/workspaces/pokecatch/story_enriched.json', 'utf8'));
const zh = JSON.parse(fs.readFileSync('D:/workspaces/pokecatch/i18n_zh.json', 'utf8'));
const DEX = d.POKEDEX, MOVES = d.MOVES, ENC = d.ENCOUNTERS, CHART = d.TYPE_CHART, EVO = d.EVOLUTIONS;
const byId = new Map(DEX.map(p => [p.id, p]));
const cn = id => (zh.pokemon[String(id)] || byId.get(id)?.name || String(id))[0];
const bst = p => Object.values(p.stats).reduce((a, b) => a + b, 0);

const parent = new Map(DEX.map(p => [p.id, p.id]));
const find = x => { while (parent.get(x) !== x) x = parent.get(x); return x; };
for (const [from, list] of Object.entries(EVO)) for (const e of list)
  if (parent.has(+from) && parent.has(e.to)) { const a = find(+from), b = find(e.to); if (a !== b) parent.set(b, a); }

const eff = (atk, defs) => defs.reduce((m, t) => m * (CHART[atk]?.[t] ?? 1), 1);
const stabMove = (p, type) => (p.learn || []).map(([, k]) => k)
  .filter(k => MOVES[k]?.type === type && MOVES[k]?.cat !== 'status' && (MOVES[k]?.power ?? 0) > 0)
  .sort((a, b) => MOVES[b].power - MOVES[a].power)[0] || '';

function poolUpTo(chIdx) {
  const pool = new Map();
  const add = (id, lv, src) => {
    if (!id || !byId.has(id)) return;
    const cur = pool.get(id);
    if (!cur) pool.set(id, { src: [src], lv: lv || null });
    else { cur.src.push(src); if (lv) cur.lv = cur.lv ? [Math.min(cur.lv[0], lv[0]), Math.max(cur.lv[1], lv[1])] : lv; }
  };
  for (const s of enr.steps) {
    if (s.chapter > chIdx) continue;
    for (const a of s.areas || []) for (const e of ENC[a] || []) add(e[0], [e[1], e[2]], s.name);
    if (s.gift) for (const c of s.gift.choices || []) add(c, [s.gift.level, s.gift.level], s.name);
    if (s.id) add(s.id, [s.level, s.level], s.name);
  }
  return pool;
}

const out = [];
for (const c of enr.chapters.filter(x => x.region === 'kanto')) {
  const gym = c.gym;
  if (!gym?.team?.length) continue;
  const team = gym.team.map(([id, lv]) => ({ id, lv, p: byId.get(id) })).filter(t => t.p);
  const defs = team.map(t => t.p.types);
  const cap = c.cap;

  const attack = Object.keys(CHART).map(t => {
    const ms = defs.map(dd => eff(t, dd));
    return { t, weak: ms.filter(m => m >= 2).length, avg: ms.reduce((a, b) => a + b) / ms.length };
  }).filter(a => a.avg > 1).sort((a, b) => b.weak - a.weak || b.avg - a.avg).slice(0, 4);

  const incoming = [...new Set(team.flatMap(t => t.p.types))];
  const topTypes = attack.slice(0, 3).map(a => a.t);
  const pool = poolUpTo(c.idx);
  const cands = [];
  for (const [id, info] of pool) {
    const p = byId.get(id);
    if (!p) continue;
    const stab = p.types.filter(t => topTypes.includes(t));
    if (!stab.length) continue;          // must actually be one of the weak-to types
    let best = { t: null, avg: 0, weak: 0 };
    for (const t of stab) {
      const ms = defs.map(dd => eff(t, dd));
      const avg = ms.reduce((a, b) => a + b) / ms.length;
      const weak = ms.filter(m => m >= 2).length;
      if (weak > best.weak || (weak === best.weak && avg > best.avg)) best = { t, avg, weak };
    }
    const taken = incoming.reduce((m, t) => m * eff(t, p.types), 1);
    const near = info.lv ? Math.min(0, (info.lv[1] - cap) / 4) : 0;
    const score = (best.t === topTypes[0] ? 3 : best.t === topTypes[1] ? 2 : 1)
      + best.avg * 1.2 - 0.5 * taken + 0.005 * bst(p) + near
      - (p.legendary || p.mythical ? 1.2 : 0);
    cands.push({ id, fam: find(id), name: cn(id), fr: p.name, types: p.types, lv: info.lv,
      src: [...new Set(info.src)].slice(0, 2), atkType: best.t, atkAvg: +best.avg.toFixed(2),
      weakOn: best.weak, taken: +taken.toFixed(2),
      move: MOVES[stabMove(p, best.t)]?.name || '', bst: bst(p),
      legend: !!(p.legendary || p.mythical), score: +score.toFixed(2) });
  }
  const bestByFam = new Map();
  for (const x of cands) {
    const cur = bestByFam.get(x.fam);
    if (!cur || x.bst > cur.bst) bestByFam.set(x.fam, x);
  }
  const top = [...bestByFam.values()].sort((a, b) => b.score - a.score).slice(0, 5);
  out.push({ chapter: c.idx, name: c.name, place: gym.name, boss: gym.leader, badge: gym.badge,
    type: gym.type, band: c.band, cap,
    team: team.map(t => ({ name: cn(t.id), fr: t.p.name, lv: t.lv, types: t.p.types })),
    attack, top });
}
fs.writeFileSync('D:/workspaces/pokecatch/kanto3.json', JSON.stringify(out, null, 1));
for (const c of out) {
  console.log(`#${c.chapter} ${c.boss} cap${c.cap} | ` + c.team.map(t => `${t.name}${t.lv}`).join(','));
  console.log('  弱点:', c.attack.slice(0, 3).map(a => `${a.t}(${a.weak}只)`).join(' '));
  console.log('  上阵:', c.top.slice(0, 4).map(x => `${x.name}[${x.atkType}${x.lv ? ' ' + x.lv.join('-') : ''}]${x.legend ? '(神兽)' : ''}`).join(' '));
}
