const fs = require('fs');

// ---------- gen.mjs：招式选择改为「控制优先 + 克制覆盖 + 丢弃弱招」 ----------
const gp = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(gp, 'utf8');

if (g.includes('moveStatus')) { console.log('gen.mjs 已改'); process.exit(0); }

// 1) 数据源
g = g.replace("const MOVES = d.MOVES;",
`const MOVES = d.MOVES;
const MOVE_STATUS = JSON.parse(fs.readFileSync('move_status.json', 'utf8'));  // 招式 -> [状态, 触发率]（来自游戏代码）
const STATUS_RANK = { sleep: 6, paralysis: 5, freeze: 4, confusion: 3, tri: 3, poison: 2, burn: 1 };`);

// 2) 新的 movesOf
const oldFn = g.match(/function movesOf\(p\) \{[\s\S]*?\n\}/);
if (!oldFn) { console.log('未匹配 movesOf'); process.exit(1); }

const newFn = `function movesOf(p) {
  const STAB = p.types || [];
  const dmg = [];
  const ctrl = [];
  for (const [, key] of p.learn || []) {
    const m = MOVES[key];
    if (!m) continue;
    const st = MOVE_STATUS[key];
    if (st && st[0] && (st[1] || 0) >= 30) {
      // 控制类：状态越强越优先，其次看触发率
      ctrl.push([key, m.type, 0, 0, st[0], st[1] || 0]);
    }
    if (m.cat === 'status' || !m.power) continue;
    const isSpec = m.cat === 'spec' ? 1 : 0;
    const score = m.power * (STAB.includes(m.type) ? 1.5 : 1) * ((m.acc ?? 100) / 100);
    dmg.push({ key, type: m.type, power: m.power, isSpec, score, acc: m.acc ?? 100 });
  }
  ctrl.sort((a, b) => (STATUS_RANK[b[4]] || 0) - (STATUS_RANK[a[4]] || 0) || b[5] - a[5]);
  const picked = ctrl.slice(0, 2);           // 最多带两个控制招

  // 每个属性保留最强的一招（威力 < 40 的先不进，除非凑不满）
  dmg.sort((a, b) => b.score - a.score);
  const byType = new Map();
  for (const m of dmg) {
    const prev = byType.get(m.type);
    if (!prev || m.score > prev.score) byType.set(m.type, m);
  }
  const strong = [...byType.values()].filter(m => m.power >= 40).sort((a, b) => b.score - a.score);
  for (const m of strong) {
    if (picked.length >= 6) break;
    picked.push([m.key, m.type, m.power, m.isSpec, null, 0]);
  }
  if (picked.length < 6) {
    for (const m of dmg) {
      if (picked.length >= 6) break;
      if (picked.some(x => x[0] === m.key)) continue;
      picked.push([m.key, m.type, m.power, m.isSpec, null, 0]);
    }
  }
  return picked.slice(0, 6);
}`;

g = g.replace(oldFn[0], newFn);

// 3) 常量加入 cfg
g = g.replace(`const cfg = {
  GYM_DAMAGE: d.CONFIG.GYM_DAMAGE,
  HP_BOOST: d.CONFIG.HP_BOOST,
  LEVEL_GAP: d.CONFIG.LEVEL_GAP,
  LEGEND: d.CONFIG.LEGEND_ZONE,
};`,
`const cfg = {
  GYM_DAMAGE: d.CONFIG.GYM_DAMAGE,
  HP_BOOST: d.CONFIG.HP_BOOST,
  LEVEL_GAP: d.CONFIG.LEVEL_GAP,
  LEGEND: d.CONFIG.LEGEND_ZONE,
  DOT_TURNS: 5,
  PARA_TURNS: 3,
  FULL_PARA_CHANCE: d.CONFIG.FULL_PARA_CHANCE ?? 0.25,
  THAW_CHANCE: d.CONFIG.THAW_CHANCE ?? 0.2,
};`);

fs.writeFileSync(gp, g, 'utf8');
console.log('gen.mjs 已改为控制优先规则');
