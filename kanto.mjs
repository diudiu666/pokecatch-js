import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('D:/workspaces/pokecatch/data.json', 'utf8'));
const enr = JSON.parse(fs.readFileSync('D:/workspaces/pokecatch/story_enriched.json', 'utf8'));
const DEX = d.POKEDEX, MOVES = d.MOVES, ENC = d.ENCOUNTERS, CHART = d.TYPE_CHART;
const byId = new Map(DEX.map(p => [p.id, p]));
const CH = enr.chapters, STEPS = enr.steps;

const eff = (atk, defs) => defs.reduce((m, t) => m * (CHART[atk]?.[t] ?? 1), 1);
const dmgTypes = p => [...new Set((p.learn || [])
  .map(([, k]) => MOVES[k])
  .filter(m => m && m.cat !== 'status' && (m.power ?? 0) > 0)
  .map(m => m.type))];
const bestMoveOf = (p, type) => (p.learn || [])
  .map(([, k]) => k).filter(k => MOVES[k]?.type === type && (MOVES[k]?.power ?? 0) > 0)
  .sort((a, b) => (MOVES[b].power ?? 0) - (MOVES[a].power ?? 0))[0] || '';

// pool of species obtainable up to a chapter, with the level you'd catch them at
function poolUpTo(chIdx) {
  const pool = new Map(); // id -> {src, lv:[lo,hi]}
  const add = (id, lv, src) => {
    if (!id || !byId.has(id)) return;
    const cur = pool.get(id);
    if (!cur) pool.set(id, { src: [src], lv: lv || null });
    else { cur.src.push(src); if (lv) cur.lv = cur.lv ? [Math.min(cur.lv[0], lv[0]), Math.max(cur.lv[1], lv[1])] : lv; }
  };
  for (const s of STEPS) {
    if (s.chapter > chIdx) continue;
    for (const a of s.areas || []) for (const e of ENC[a] || []) add(e[0], [e[1], e[2]], s.name);
    if (s.gift) for (const c of s.gift.choices || []) add(c, [s.gift.level, s.gift.level], s.name + '(赠送)');
    if (s.id) add(s.id, [s.level, s.level], s.name + '(定点)');
  }
  return pool;
}

const KANTO = CH.filter(c => c.region === 'kanto');
const out = [];
for (const c of KANTO) {
  const gym = c.gym;
  if (!gym || !gym.team?.length) continue;
  const team = gym.team.map(([id, lv]) => ({ id, lv, p: byId.get(id) })).filter(t => t.p);
  const defs = team.map(t => t.p.types);
  const cap = c.cap;

  // best attack types against this team
  const attack = Object.keys(CHART).map(t => {
    const ms = defs.map(dd => eff(t, dd));
    const weak = ms.filter(m => m >= 2).length;
    const resist = ms.filter(m => m <= 0.5).length;
    const avg = ms.reduce((a, b) => a + b, 0) / ms.length;
    return { t, weak, resist, avg };
  }).filter(a => a.avg > 1)
    .sort((a, b) => b.weak - a.weak || b.avg - a.avg || a.resist - b.resist).slice(0, 4);

  // what the team hits with (their own types as STAB)
  const incoming = [...new Set(team.flatMap(t => t.p.types))];

  // candidates
  const pool = poolUpTo(c.idx);
  const cands = [];
  for (const [id, info] of pool) {
    const p = byId.get(id);
    if (!p) continue;
    if (info.lv && info.lv[0] > cap + 5) continue;
    const moves = dmgTypes(p);
    if (!moves.length) continue;
    let best = { t: null, avg: 0, weak: 0 };
    for (const t of moves) {
      const ms = defs.map(dd => eff(t, dd));
      const avg = ms.reduce((a, b) => a + b, 0) / ms.length;
      const weak = ms.filter(m => m >= 2).length;
      if (weak > best.weak || (weak === best.weak && avg > best.avg)) best = { t, avg, weak };
    }
    const taken = incoming.reduce((m, t) => m * eff(t, p.types), 1);
    const score = best.weak * 2 + best.avg - 0.6 * taken - 0.2 * (info.lv ? Math.max(0, info.lv[0] - cap) / 10 : 0);
    if (best.weak === 0 && best.avg <= 1) continue;
    cands.push({
      id, name: p.name, types: p.types, lv: info.lv, src: [...new Set(info.src)].slice(0, 2),
      atkType: best.t, atkAvg: +best.avg.toFixed(2), weakOn: best.weak, taken: +taken.toFixed(2),
      move: bestMoveOf(p, best.t), score: +score.toFixed(2),
    });
  }
  cands.sort((a, b) => b.score - a.score);
  out.push({
    chapter: c.idx, inRegion: c.inRegion, name: c.name, place: gym.name, boss: gym.leader,
    badge: gym.badge, type: gym.type, band: c.band, cap: c.cap,
    team: team.map(t => ({ id: t.id, name: t.p.name, lv: t.lv, types: t.p.types })),
    attack, top: cands.slice(0, 6),
  });
}

fs.writeFileSync('D:/workspaces/pokecatch/kanto.json', JSON.stringify(out, null, 1));
for (const c of out) {
  console.log(`\n#${c.chapter} ${c.name} | ${c.boss} | cap ${c.cap} | team: ` +
    c.team.map(t => `${t.name}${t.lv}(${t.types.join('/')})`).join(', '));
  console.log('  弱点攻击属性:', c.attack.map(a => `${a.t}(x${a.avg.toFixed(1)},${a.weak}只弱)`).join(' '));
  console.log('  推荐:', c.top.slice(0, 4).map(x => `${x.name}${x.lv ? x.lv.join('-') : ''}[${x.atkType}]`).join(' '));
}
