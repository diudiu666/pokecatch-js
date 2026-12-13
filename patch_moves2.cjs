const fs = require('fs');
const gp = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(gp, 'utf8');

const old = g.match(/function movesOf\(p\) \{[\s\S]*?\n\}/);
if (!old) { console.log('未匹配 movesOf'); process.exit(1); }

const fn = `function movesOf(p) {
  const STAB = p.types || [];
  const all = new Map();   // key -> move（同一招只保留一条，同时带威力和状态）
  for (const [, key] of p.learn || []) {
    const m = MOVES[key];
    if (!m) continue;
    const st = MOVE_STATUS[key];
    const status = st && st[0] && (st[1] || 0) >= 10 ? st[0] : null;
    const chance = status ? (st[1] || 0) : 0;
    const isSpec = m.cat === 'spec' ? 1 : 0;
    const power = m.cat === 'status' ? 0 : (m.power || 0);
    all.set(key, { key, type: m.type, power, isSpec, status, chance, acc: m.acc ?? 100,
      score: power * (STAB.includes(m.type) ? 1.5 : 1) * ((m.acc ?? 100) / 100) });
  }

  const picked = [];
  const usedKey = new Set();

  // 1) 控制招：状态越强越优先，其次触发率（带伤害的控制招一并保留威力）
  const ctrl = [...all.values()]
    .filter(m => m.status && m.chance >= 30)
    .sort((a, b) => (STATUS_RANK[b.status] || 0) - (STATUS_RANK[a.status] || 0) || b.chance - a.chance);
  for (const m of ctrl) {
    if (picked.length >= 2) break;              // 最多两个控制位
    if (usedKey.has(m.key)) continue;
    picked.push(m); usedKey.add(m.key);
  }

  // 2) 伤害招：每个属性保留最强的一招，威力 < 40 的先不用
  const dmg = [...all.values()].filter(m => m.power > 0 && !usedKey.has(m.key));
  const byType = new Map();
  for (const m of dmg.sort((a, b) => b.score - a.score)) {
    if (!byType.has(m.type)) byType.set(m.type, m);
  }
  const strong = [...byType.values()].filter(m => m.power >= 40).sort((a, b) => b.score - a.score);
  for (const m of strong) {
    if (picked.length >= 6) break;
    if (usedKey.has(m.key)) continue;
    picked.push(m); usedKey.add(m.key);
  }

  // 3) 还不够 6 个：用剩下的伤害招补（同属性不再重复）
  if (picked.length < 6) {
    const haveType = new Set(picked.map(m => m.type));
    for (const m of dmg.sort((a, b) => b.score - a.score)) {
      if (picked.length >= 6) break;
      if (usedKey.has(m.key) || haveType.has(m.type)) continue;
      picked.push(m); usedKey.add(m.key); haveType.add(m.type);
    }
  }
  return picked.slice(0, 6).map(m => [m.key, m.type, m.power, m.isSpec, m.status, m.chance]);
}`;

g = g.replace(old[0], fn);
fs.writeFileSync(gp, g, 'utf8');
console.log('movesOf 已重写');
