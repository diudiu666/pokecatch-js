import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const enr = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));
const zh = JSON.parse(fs.readFileSync('i18n_zh.json', 'utf8'));
const byId = new Map(d.POKEDEX.map(p => [p.id, p]));
const MOVES = d.MOVES, CHART = d.TYPE_CHART;
const cn = id => (zh.pokemon[String(id)] || byId.get(id)?.name || id)[0];
const eff = (a, defs) => defs.reduce((m, t) => m * (CHART[a]?.[t] ?? 1), 1);
const dmg = p => [...new Set((p.learn || []).map(([, k]) => MOVES[k])
  .filter(m => m && m.cat !== 'status' && (m.power ?? 0) > 0).map(m => m.type))];

// 你的六只 + 当前等级（来自面板）
const MINE = [[82, 94], [143, 93], [130, 92], [149, 89], [3, 95], [76, 90]];

const BOSSES = enr.chapters.filter(c => c.idx >= 10 && c.idx <= 14 && c.gym?.team?.length).map(c => {
  const team = c.gym.team.map(([id]) => byId.get(id));
  return { ch: c.idx, who: c.gym.leader, cap: c.cap, names: team.map(p => cn(p.id)),
    defs: team.map(p => p.types), atk: [...new Set(team.flatMap(p => p.types))] };
});

const head = ['精灵'.padEnd(12)];
for (const b of BOSSES) head.push(b.who.padEnd(14));
console.log(head.join(''));
console.log('—'.repeat(96));
for (const [id, lv] of MINE) {
  const p = byId.get(id);
  const cells = BOSSES.map(b => {
    let best = { t: null, se: 0, avg: 0 };
    for (const t of dmg(p)) {
      const ms = b.defs.map(dd => eff(t, dd));
      const se = ms.filter(x => x >= 2).length;
      const avg = ms.reduce((a, c) => a + c) / ms.length;
      if (se > best.se || (se === best.se && avg > best.avg)) best = { t, se, avg };
    }
    const inc = b.atk.map(t => eff(t, p.types));
    const worst = Math.max(...inc);
    const flag = worst >= 4 ? '‼' : worst >= 2 ? '!' : '';
    return `${best.t}克${best.se}${flag}`.padEnd(14);
  });
  console.log(`${(cn(id) + ' ' + lv).padEnd(12)}` + cells.join(''));
}
console.log('\n‼ = 被该场某属性 4 倍克制   ! = 2 倍');
for (const b of BOSSES) console.log(`  ${b.who}(cap${b.cap}): ${b.names.join('、')}`);
