import fs from 'node:fs';
const save = JSON.parse(fs.readFileSync('save.json', 'utf8'));
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const enr = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));
const zh = JSON.parse(fs.readFileSync('i18n_zh.json', 'utf8'));
const byId = new Map(d.POKEDEX.map(p => [p.id, p]));
const MOVES = d.MOVES, CHART = d.TYPE_CHART;
const cn = id => (zh.pokemon[String(id)] || byId.get(id)?.name || id)[0];
const bst = p => Object.values(p.stats).reduce((a, b) => a + b, 0);
const eff = (a, defs) => defs.reduce((m, t) => m * (CHART[a]?.[t] ?? 1), 1);
const dmgTypes = p => [...new Set((p.learn || []).map(([, k]) => MOVES[k])
  .filter(m => m && m.cat !== 'status' && (m.power ?? 0) > 0).map(m => m.type))];

const B = enr.chapters.filter(c => c.idx >= 10 && c.idx <= 14 && c.gym?.team?.length).map(c => {
  const team = c.gym.team.map(([id]) => byId.get(id));
  return {
    ch: c.idx, who: c.gym.leader, type: c.gym.type, cap: c.cap,
    defs: team.map(p => p.types),
    atkTypes: [...new Set(team.flatMap(p => p.types))],
    names: team.map(p => cn(p.id)),
  };
});

// 等级上限逐场提高，按“实际能练到的等级”折算
const capFor = ch => (ch === 10 ? 83 : ch === 11 ? 88 : ch === 12 ? 93 : ch === 13 ? 98 : 100);

function scoreVs(p, lv, b) {
  let best = { t: null, avg: 0, se: 0 };
  for (const t of dmgTypes(p)) {
    const ms = b.defs.map(dd => eff(t, dd));
    const se = ms.filter(x => x >= 2).length;
    const avg = ms.reduce((a, c) => a + c) / ms.length;
    if (se > best.se || (se === best.se && avg > best.avg)) best = { t, avg, se };
  }
  // 防御：对每种来袭属性取平均（而不是相乘，避免免疫把整体压成 0）
  const inc = b.atkTypes.map(t => eff(t, p.types));
  const taken = inc.reduce((a, c) => a + c) / inc.length;
  const off = best.se * 0.9 + best.avg;
  const def = 1.6 - Math.min(taken, 4) * 0.55;
  const lvFactor = Math.min(lv, capFor(b.ch)) / 100;
  return { t: best.t, se: best.se, avg: +best.avg.toFixed(2), taken: +taken.toFixed(2),
    s: +(off * 1.7 + def + bst(p) / 700 + lvFactor * 1.2).toFixed(2) };
}

const pool = save.mons.filter(m => m.level >= 66 && byId.has(m.id));
const M = new Map(pool.map(m => [m.uid, { m, p: byId.get(m.id) }]));
for (const [u, v] of M) v.rows = B.map(b => scoreVs(v.p, v.m.level, b));

const obj = sel => {
  let total = 0;
  for (let i = 0; i < B.length; i++) {
    const ss = sel.map(u => M.get(u).rows[i].s).sort((a, b) => b - a);
    // 每场只算“扛得住的两只 + 半只替补”，逼它选全覆盖而不是单场爆发
    total += (ss[0] || 0) + (ss[1] || 0) * 0.7 + (ss[2] || 0) * 0.3;
  }
  return total;
};

const picked = [];
const left = new Set(M.keys());
while (picked.length < 6) {
  let bu = null, bv = -1;
  for (const u of left) { const v = obj([...picked, u]); if (v > bv) { bv = v; bu = u; } }
  picked.push(bu); left.delete(bu);
}

console.log('=== 连续六人（覆盖五场）===');
picked.forEach((u, i) => {
  const { m, p, rows } = M.get(u);
  console.log(`\n${i + 1}. ${cn(m.id)} Lv.${m.level}  ${p.types.join('/')}  BST${bst(p)}`);
  B.forEach((b, j) => console.log(
    `   vs ${b.who.padEnd(6)}(cap${b.cap}) 打点:${rows[j].t} 克制${rows[j].se}只 均伤x${rows[j].avg} 承受x${rows[j].taken} 分${rows[j].s}`));
});
const cur = save.team.filter(u => M.has(u));
console.log(`\n当前队 ${cur.length} 人总分 ${obj(cur).toFixed(1)} / 推荐六人 ${obj(picked).toFixed(1)}`);

console.log('\n=== 每场最佳先发（限已选六人）===');
B.forEach((b, i) => {
  const r = picked.map(u => ({ u, ...M.get(u).rows[i], n: cn(M.get(u).m.id) })).sort((a, c) => c.s - a.s);
  console.log(`  ${b.who}: ` + r.map(x => `${x.n}(${x.t},${x.se}只)`).join(' > '));
});

console.log('\n=== 未入选但某场很强的 ===');
B.forEach((b, i) => {
  const r = [...M.entries()].filter(([u]) => !picked.includes(u))
    .map(([u, v]) => ({ n: cn(v.m.id), lv: v.m.level, ...v.rows[i] })).sort((a, c) => c.s - a.s).slice(0, 2);
  console.log(`  ${b.who}: ` + r.map(x => `${x.n}Lv.${x.lv}(${x.t},${x.se}只)`).join(' , '));
});
