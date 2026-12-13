import fs from 'node:fs';
const save = JSON.parse(fs.readFileSync('save.json', 'utf8'));
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const enr = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));
const zh = JSON.parse(fs.readFileSync('i18n_zh.json', 'utf8'));
const byId = new Map(d.POKEDEX.map(p => [p.id, p]));
const MOVES = d.MOVES, CHART = d.TYPE_CHART;
const cn = id => (zh.pokemon[String(id)] || byId.get(id)?.name || id)[0];
const eff = (a, defs) => defs.reduce((m, t) => m * (CHART[a]?.[t] ?? 1), 1);
const dmgTypes = p => [...new Set((p.learn || []).map(([, k]) => MOVES[k])
  .filter(m => m && m.cat !== 'status' && (m.power ?? 0) > 0).map(m => m.type))];
const capFor = ch => (ch === 10 ? 83 : ch === 11 ? 88 : ch === 12 ? 93 : ch === 13 ? 98 : 100);

const B = enr.chapters.filter(c => c.idx >= 10 && c.idx <= 14 && c.gym?.team?.length).map(c => {
  const team = c.gym.team.map(([id]) => byId.get(id));
  return { ch: c.idx, who: c.gym.leader, defs: team.map(p => p.types),
    atkTypes: [...new Set(team.flatMap(p => p.types))], names: team.map(p => cn(p.id)) };
});

// 候选：按属性挑，覆盖五场
const WANT = [130, 82, 143, 3, 80, 28]; // 暴鲤龙 三合一磁怪 卡比兽 妙蛙花 呆壳兽 穿山王
const mine = WANT.map(id => {
  const m = save.mons.filter(x => x.id === id).sort((a, b) => b.level - a.level)[0];
  return m ? { m, p: byId.get(m.id) } : null;
}).filter(Boolean);

for (const b of B) {
  console.log(`\n=== ${b.who} (cap${b.cap}) — ${b.names.join('、')} ===`);
  for (const { m, p } of mine) {
    let best = { t: null, se: 0, avg: 0 };
    for (const t of dmgTypes(p)) {
      const ms = b.defs.map(dd => eff(t, dd));
      const se = ms.filter(x => x >= 2).length;
      const avg = ms.reduce((a, c) => a + c) / ms.length;
      if (se > best.se || (se === best.se && avg > best.avg)) best = { t, se, avg };
    }
    const inc = b.atkTypes.map(t => eff(t, p.types));
    const taken = inc.reduce((a, c) => a + c) / inc.length;
    const worst = Math.max(...inc);
    const flag = worst >= 4 ? ' ‼️被4倍克制' : worst >= 2 ? ' 弱' : '';
    console.log(`  ${cn(m.id).padEnd(6)} Lv.${String(m.level).padEnd(3)} ` +
      `打点 ${String(best.t).padEnd(9)} 克制${best.se}只 均伤x${best.avg.toFixed(2)}  | 被打均x${taken.toFixed(2)} 最坏x${worst}${flag}`);
  }
}
