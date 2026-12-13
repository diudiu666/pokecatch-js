// 用 v3.6.0 同款真实公式模拟：炎帝（Lv100, HP×4, 伤害×0.6）vs 你的 100 级主力
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const DEX = new Map(d.POKEDEX.map(p => [p.id, p]));
const MOVES = d.MOVES, CHART = d.TYPE_CHART, C = d.CONFIG;
const eff = (a, defs) => defs.reduce((m, t) => m * (CHART[a]?.[t] ?? 1), 1);

const statMult = m => (1 + (m && m.shiny ? 0.1 : 0)) * ((m && m.statMult) || 1);
const statOf = (base, lv, mult) => Math.floor((Math.floor(2 * base * lv / 100) + 5) * (mult || 1));
const maxHpOf = (baseHp, lv, mult, hpMult) =>
  Math.floor(Math.floor((Math.floor(2 * baseHp * lv / 100) + lv + 10) * (mult || 1))
    * Math.min(C.HP_LEVEL_MAX, 1 + C.HP_LEVEL_SCALE * lv / 100) * C.HP_BOOST * (hpMult || 1));

function bestMove(p, foeTypes) {
  let best = null;
  for (const [, k] of p.learn || []) {
    const m = MOVES[k];
    if (!m || m.cat === 'status' || !m.power) continue;
    const e = eff(m.type, foeTypes);
    if (e <= 0) continue;
    const v = m.power * e * (p.types.includes(m.type) ? 1.5 : 1);
    if (!best || v > best.v) best = { m, e, v };
  }
  return best;
}

function dmg(atkP, atkLv, atkMul, defP, defLv, defMul, mult) {
  const mv = bestMove(atkP, defP.types);
  if (!mv) return 1;
  const A = statOf(mv.m.cat === 'phys' ? atkP.stats.atk : atkP.stats.spa, atkLv, atkMul);
  const D = statOf(mv.m.cat === 'phys' ? defP.stats.def : defP.stats.spd, defLv, defMul);
  const raw = (2 * atkLv / 5 + 2) * mv.m.power * A / Math.max(1, D) / 50 + 2;
  const stab = atkP.types.includes(mv.m.type) ? 1.5 : 1;
  return Math.max(1, Math.floor(raw * stab * mv.e * Math.pow(C.LEVEL_GAP, atkLv - defLv) * mult));
}

function battle(mine, foes, foeDmg) {
  const A = mine.map(m => ({ ...m, mul: statMult(m), hp: maxHpOf(DEX.get(m.id).stats.hp, m.level, statMult(m), 1) }));
  const B = foes.map(f => ({ ...f, mul: 1, hp: maxHpOf(DEX.get(f.id).stats.hp, f.level, 1, f.hpMult) }));
  let i = 0, j = 0, t = 0;
  while (i < A.length && j < B.length && t++ < 500) {
    const a = A[i], b = B[j], pa = DEX.get(a.id), pb = DEX.get(b.id);
    const first = statOf(pa.stats.spe, a.level, a.mul) >= statOf(pb.stats.spe, b.level, b.mul);
    const hitA = () => { b.hp -= dmg(pa, a.level, a.mul, pb, b.level, b.mul, 1); };
    const hitB = () => { a.hp -= dmg(pb, b.level, b.mul, pa, a.level, a.mul, foeDmg); };
    if (first) { hitA(); if (b.hp > 0) hitB(); } else { hitB(); if (a.hp > 0) hitA(); }
    if (a.hp <= 0) i++;
    if (b.hp <= 0) j++;
  }
  return { win: j >= B.length && i < A.length, turns: t, left: A.length - i };
}

const entei = { id: 244, level: 100, hpMult: C.LEGEND_ZONE.ROAM_HP };
console.log('炎帝 Lv100 真实血量:', maxHpOf(DEX.get(244).stats.hp, 100, 1, C.LEGEND_ZONE.ROAM_HP));

const boss = { id: 244, level: 100, hpMult: C.LEGEND_ZONE.ROAM_HP };
const teams = {
  '隆隆岩单人': [{ id: 76, level: 100 }],
  '隆隆岩+暴鲤龙+快龙': [{ id: 76, level: 100 }, { id: 130, level: 100 }, { id: 149, level: 100 }],
  '六只主力（含妙蛙花/三合一磁怪）': [
    { id: 76, level: 100 }, { id: 130, level: 100 }, { id: 149, level: 100 },
    { id: 143, level: 100 }, { id: 3, level: 100 }, { id: 82, level: 100 },
  ],
  '全是特攻手（水箭龟/妙蛙花/三合一磁怪）': [
    { id: 9, level: 100 }, { id: 3, level: 100 }, { id: 82, level: 100 },
  ],
};
for (const [name, team] of Object.entries(teams)) {
  const r = battle(team, [boss], C.LEGEND_ZONE.ROAM_POWER);
  console.log(`${name.padEnd(30)} ${r.win ? '✅ 赢' : '❌ 输'}  剩余 ${r.left} 只，${r.turns} 回合`);
}
