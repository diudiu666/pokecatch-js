// 用游戏真实的伤害公式模拟战斗，检验推荐阵容能不能打赢
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const e = JSON.parse(fs.readFileSync('story_enriched.json', 'utf8'));
const DEX = new Map(d.POKEDEX.map(p => [p.id, p]));
const MOVES = d.MOVES, CHART = d.TYPE_CHART;
const eff = (a, defs) => defs.reduce((m, t) => m * (CHART[a]?.[t] ?? 1), 1);

// 简化版个体能力值（本作没有个体值/努力值，按等级线性）
const stat = (base, lv) => Math.floor(base * 2 * lv / 100) + 5;
const hpOf = (p, lv) => Math.floor(p.stats.hp * 2 * lv / 100) + lv + 10;

function bestMove(p, foeTypes, lv) {
  let best = null;
  for (const [, k] of p.learn || []) {
    const m = MOVES[k];
    if (!m || m.cat === 'status' || !m.power) continue;
    const ef = eff(m.type, foeTypes);
    if (ef <= 0) continue;
    const v = m.power * ef * (p.types.includes(m.type) ? 1.5 : 1);
    if (!best || v > best.v) best = { k, m, ef, v };
  }
  return best;
}

// 真实公式：((2L/5+2)*power*A/D/50+2) * STAB * 克制 * 1.06^(L攻-L防)
function damage(atkP, atkLv, defP, defLv, mv, mult = 1) {
  const isPhys = mv.m.cat === 'phys';
  const A = stat(isPhys ? atkP.stats.atk : atkP.stats.spa, atkLv);
  const D = stat(isPhys ? defP.stats.def : defP.stats.spd, defLv);
  const stab = atkP.types.includes(mv.m.type) ? 1.5 : 1;
  const gap = Math.pow(1.06, atkLv - defLv);
  const raw = (2 * atkLv / 5 + 2) * mv.m.power * A / Math.max(1, D) / 50 + 2;
  return Math.max(1, Math.floor(raw * stab * mv.ef * gap * mult));
}

// 简易 1v1 顺序战：双方各自最优招，谁先手看速度
function battle(mine, theirs, bossHpMult = 0.468, bossDmg = 1.3) {
  let a = mine.map(m => ({ ...m, hp: hpOf(DEX.get(m.id), m.lv), max: hpOf(DEX.get(m.id), m.lv) }));
  let b = theirs.map(m => ({ ...m, hp: Math.round(hpOf(DEX.get(m.id), m.lv) * bossHpMult),
                             max: Math.round(hpOf(DEX.get(m.id), m.lv) * bossHpMult) }));
  let i = 0, j = 0, turns = 0;
  while (i < a.length && j < b.length && turns < 400) {
    turns++;
    const A = a[i], B = b[j];
    const pA = DEX.get(A.id), pB = DEX.get(B.id);
    const mA = bestMove(pA, pB.types, A.lv), mB = bestMove(pB, pA.types, B.lv);
    const spdA = stat(pA.stats.spe, A.lv), spdB = stat(pB.stats.spe, B.lv);
    const first = spdA >= spdB ? 'A' : 'B';
    const hitA = () => { if (mA) B.hp -= damage(pA, A.lv, pB, B.lv, mA); };
    const hitB = () => { if (mB) A.hp -= damage(pB, B.lv, pA, A.lv, mB, bossDmg); };
    if (first === 'A') { hitA(); if (B.hp > 0) hitB(); } else { hitB(); if (A.hp > 0) hitA(); }
    if (A.hp <= 0) i++;
    if (B.hp <= 0) j++;
  }
  return { win: i < a.length && j >= b.length, turns, leftMine: a.length - i, leftFoe: b.length - j };
}

const c = e.chapters.find(x => x.idx === 32);
const boss = c.gym.team.map(([id, lv]) => ({ id, lv }));

const scenarios = {
  '丰缘新号 5 只 Lv5（本地锁，只有本地怪）': [
    { id: 255, lv: 5 }, { id: 261, lv: 2 }, { id: 263, lv: 2 }, { id: 273, lv: 6 }, { id: 265, lv: 4 },
  ],
  '6 只 Lv100（若关都/城都可上）': [
    { id: 3, lv: 100 }, { id: 130, lv: 100 }, { id: 143, lv: 100 }, { id: 149, lv: 100 }, { id: 76, lv: 100 }, { id: 82, lv: 100 },
  ],
  '6 只 Lv18（本章上限，本地怪）': [
    { id: 255, lv: 18 }, { id: 261, lv: 18 }, { id: 263, lv: 18 }, { id: 273, lv: 18 }, { id: 265, lv: 18 }, { id: 266, lv: 18 },
  ],
};

console.log(`对手：${boss.map(b => DEX.get(b.id).name + ' Lv' + b.lv).join('、')}  上限 ${c.cap}\n`);
for (const [name, team] of Object.entries(scenarios)) {
  let wins = 0;
  for (let k = 0; k < 200; k++) if (battle(team, boss).win) wins++;
  console.log(`${name.padEnd(34)} 胜率 ${wins / 2}%`);
}
