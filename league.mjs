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

// 10..14 五场联盟战
const bosses = enr.chapters.filter(c => c.idx >= 10 && c.idx <= 14 && c.gym?.team?.length);
const B = bosses.map(c => {
  const team = c.gym.team.map(([id, lv]) => ({ id, p: byId.get(id) }));
  return {
    ch: c.idx, name: c.name, who: c.gym.leader, type: c.gym.type, cap: c.cap,
    defs: team.map(t => t.p.types),
    atkTypes: [...new Set(team.flatMap(t => t.p.types))],
    team: team.map(t => cn(t.id)),
  };
});
console.log('五场:');
for (const b of B) console.log(`  #${b.ch} ${b.who}(${b.type}) cap${b.cap} — ${b.team.join('、')}`);

// 每只对每个 boss 的得分
function scoreVs(p, b) {
  let best = { t: null, avg: 0, se: 0 };
  for (const t of dmgTypes(p)) {
    const ms = b.defs.map(dd => eff(t, dd));
    const se = ms.filter(x => x >= 2).length;
    const avg = ms.reduce((a, b2) => a + b2) / ms.length;
    if (se > best.se || (se === best.se && avg > best.avg)) best = { t, avg, se };
  }
  const taken = b.atkTypes.reduce((acc, t) => acc * eff(t, p.types), 1); // 双系乘积，>1 就是被压
  const off = best.se * 0.9 + best.avg;
  const def = 1 / Math.max(taken, 0.05);          // 越抗越高
  return { t: best.t, se: best.se, avg: +best.avg.toFixed(2), taken: +taken.toFixed(2),
    off: +off.toFixed(2), s: +(off * 1.6 + Math.min(def, 4) * 1.2 + bst(p) / 500).toFixed(2) };
}

const box = save.mons.filter(m => m.level >= 55 && byId.has(m.id));
const matrix = new Map();
for (const m of box) {
  const p = byId.get(m.id);
  matrix.set(m.uid, { m, p, rows: B.map(b => scoreVs(p, b)) });
}

// 贪心：先保证每个 boss 都有至少两只高分，再提升总分
const picked = [];
const left = new Set([...matrix.keys()]);
const obj = sel => {
  let total = 0;
  for (let i = 0; i < B.length; i++) {
    const ss = sel.map(u => matrix.get(u).rows[i].s).sort((a, b) => b - a);
    total += (ss[0] || 0) + (ss[1] || 0) * 0.6 + (ss[2] || 0) * 0.25;
  }
  return total;
};
while (picked.length < 6) {
  let bestU = null, bestV = -1;
  for (const u of left) {
    const v = obj([...picked, u]);
    if (v > bestV) { bestV = v; bestU = u; }
  }
  picked.push(bestU); left.delete(bestU);
}

console.log('\n=== 推荐连续六人 ===');
let idx = 0;
for (const u of picked) {
  const { m, p, rows } = matrix.get(u);
  idx++;
  console.log(`\n${idx}. ${cn(m.id)} Lv.${m.level}  ${p.types.join('/')}  BST${bst(p)}`);
  B.forEach((b, i) => {
    const r = rows[i];
    const mark = r.se >= 3 ? '★★' : r.se >= 1 ? '★' : '  ';
    console.log(`   ${mark} vs ${b.who.padEnd(6)} 打点:${r.t} 克制${r.se}只 均伤x${r.avg} 承受x${r.taken}`);
  });
}

console.log('\n=== 当前队伍在这五场的总分 ===');
const cur = save.team.filter(u => matrix.has(u));
console.log('  当前六人总分:', obj(cur).toFixed(2), ' 推荐六人总分:', obj(picked).toFixed(2));
console.log('\n=== 一图流：每场谁最适合先发 ===');
B.forEach((b, i) => {
  const rank = [...matrix.entries()].sort((a, c) => c[1].rows[i].s - a[1].rows[i].s).slice(0, 3);
  console.log(`  ${b.who}: ` + rank.map(([u, v]) => `${cn(v.m.id)}(${v.rows[i].t},克制${v.rows[i].se})`).join(' > '));
});

