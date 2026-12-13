import fs from 'node:fs';
const save = JSON.parse(fs.readFileSync('save.json', 'utf8'));
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const zh = JSON.parse(fs.readFileSync('i18n_zh.json', 'utf8'));
const byId = new Map(d.POKEDEX.map(p => [p.id, p]));
const MOVES = d.MOVES, CHART = d.TYPE_CHART;
const cn = id => (zh.pokemon[String(id)] || byId.get(id)?.name || id)[0];
const bst = p => Object.values(p.stats).reduce((a, b) => a + b, 0);
const eff = (a, defs) => defs.reduce((m, t) => m * (CHART[a]?.[t] ?? 1), 1);

// Olga's actual team from the live battle state
const gym = save.adv.battle.gym.gym;
const foes = save.adv.battle.enemies.map(e => ({ id: e.id, lv: e.level, p: byId.get(e.id) }));
const defs = foes.map(f => f.p.types);
console.log('对手 (科拿):');
for (const f of foes) console.log(`  #${f.id} ${cn(f.id)} Lv.${f.lv}  ${f.p.types.join('/')}  HP系数${f.hpMult}`);

const dmgTypes = p => [...new Set((p.learn || []).map(([, k]) => MOVES[k])
  .filter(m => m && m.cat !== 'status' && (m.power ?? 0) > 0).map(m => m.type))];
const bestMove = (p, t) => (p.learn || []).map(([, k]) => k)
  .filter(k => MOVES[k]?.type === t && (MOVES[k]?.cat !== 'status') && (MOVES[k]?.power ?? 0) > 0)
  .sort((a, b) => MOVES[b].power - MOVES[a].power)[0] || '';

const foeAtkTypes = [...new Set(foes.flatMap(f => f.p.types))]; // 冰/水/超能/毒 STAB
const rows = [];
for (const m of save.mons) {
  const p = byId.get(m.id);
  if (!p) continue;
  let best = { t: null, avg: 0, se: 0 };
  for (const t of dmgTypes(p)) {
    const ms = defs.map(dd => eff(t, dd));
    const se = ms.filter(x => x >= 2).length;
    const avg = ms.reduce((a, b) => a + b) / ms.length;
    if (se > best.se || (se === best.se && avg > best.avg)) best = { t, avg, se };
  }
  const stabHit = Math.max(...p.types.map(t => defs.map(dd => eff(t, dd)).reduce((a, b) => a + b) / defs.length));
  const taken = foeAtkTypes.reduce((acc, t) => acc * eff(t, p.types), 1);
  // 冰系是主要威胁：单独看冰的抗性
  const iceMult = eff('ice', p.types);
  const inTeam = save.team.includes(m.uid);
  const score = best.se * 2 + best.avg * 1.5 + Math.max(0, -Math.log(Math.max(taken, 0.01))) * 2
    + bst(p) / 400 - Math.max(0, iceMult - 1) * 1.5 + (m.level - 78) * 0.03;
  rows.push({ uid: m.uid, id: m.id, name: cn(m.id), lv: m.level, types: p.types, bst: bst(p),
    atk: best.t, move: MOVES[bestMove(p, best.t)]?.name || '', se: best.se, avg: +best.avg.toFixed(2),
    iceMult, taken: +taken.toFixed(2), inTeam, shiny: !!m.shiny, score: +score.toFixed(2) });
}

rows.sort((a, b) => b.score - a.score);
console.log('\n=== 按对科拿的适配度排序（前 16）===');
for (const r of rows.slice(0, 16)) {
  console.log(`${r.inTeam ? '★在队' : '     '} ${r.name.padEnd(6)} Lv.${r.lv} ${r.types.join('/').padEnd(12)} ` +
    `攻:${r.atk}${r.move ? '(' + r.move + ')' : ''} 克制${r.se}只 | 冰抗x${r.iceMult} | 综合${r.score}`);
}
console.log('\n=== 当前队伍表现 ===');
for (const r of rows.filter(x => x.inTeam)) {
  console.log(`  ${r.name} Lv.${r.lv} 冰抗x${r.iceMult} 对冰系输出:${r.atk} 克制${r.se}只 评分${r.score}`);
}
fs.writeFileSync('advice.json', JSON.stringify(rows, null, 1));
