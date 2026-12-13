const fs = require('fs');

// ---------- gen.mjs：为每章导出「沿途训练家属性」 ----------
const gp = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(gp, 'utf8');

if (!g.includes('const trash = {}')) {
  const block = `
// 每章沿途训练家的属性集合（来自步进里的 classes + CLASS_TYPES）
const CLASS_TYPES = d.STORY.CLASS_TYPES || {};
const trash = {};
for (const c of d.STORY.CHAPTERS) {
  const types = new Set();
  for (const s of c.steps || []) {
    if (s.kind !== 'route' || !s.classes) continue;
    for (const cl of s.classes) for (const t of (CLASS_TYPES[cl] || [])) types.add(t);
  }
  if (types.size) trash[c.idx] = [...types];
}

// 每个属性挑一只「代表怪」：BST 最接近 400 的非传说，用来模拟沿途训练家的宝可梦
const repOfType = {};
for (const t of Object.keys(d.TYPE_CHART)) {
  let best = null, bestD = 1e9;
  for (const p of d.POKEDEX) {
    if (!p.types || p.types[0] !== t) continue;
    if (p.legendary || p.mythical) continue;
    const bst = Object.values(p.stats).reduce((a, b) => a + b, 0);
    const dist = Math.abs(bst - 400);
    if (dist < bestD) { bestD = dist; best = p.id; }
  }
  if (best) repOfType[t] = best;
}
`;
  g = g.replace('const json = JSON.stringify({ species, chapters, chart, fam });',
    block + 'const json = JSON.stringify({ species, chapters, chart, fam, trash, repOfType });');
  fs.writeFileSync(gp, g, 'utf8');
  console.log('gen.mjs: trash/repOfType 已加入');
} else {
  console.log('gen.mjs: 已有');
}

// ---------- 模板：解构 + 沿途训练家战斗 ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

t = t.replace('const { species, chapters, chart, fam } = DATA;',
              'const { species, chapters, chart, fam, trash, repOfType } = DATA;');

// buildFights 末尾追加一次「沿途训练家」加权战斗
const anchor = `      return { i, name: c.cn || c.n, who: c.b ? c.b[0] : '', cap, r: c.r, foes };
    }).filter(Boolean);
  }`;
const add = `      return { i, name: c.cn || c.n, who: c.b ? c.b[0] : '', cap, r: c.r, foes };
    }).filter(Boolean);
  }

  // 沿途训练家：按本章路线职业的属性，构造一场加权战斗（权重低于首领）
  function trashFight(chIdx) {
    const types = (trash && trash[chIdx]) || null;
    if (!types || !types.length) return null;
    const c = chapters[chIdx] || {};
    const lv = Math.max(5, Math.round((c.cap || 50) * 0.92));
    const foes = [];
    const seen = new Set();
    for (const ty of types) {
      const id = repOfType && repOfType[ty];
      if (!id || seen.has(id) || !species[id]) continue;
      seen.add(id);
      foes.push({ id, lv, sp: species[id] });
    }
    if (!foes.length) return null;
    return { i: chIdx, name: '沿途训练家', who: '', cap: c.cap || 100, r: c.r, foes, w: 0.35, trash: true };
  }`;
if (!t.includes('function trashFight')) {
  t = t.replace(anchor, add);
  console.log('模板: trashFight 已加');
}

// 目标里带上沿途战斗
const oldF = `    const liveNow = liveFight(save, chIdx);
    const fights = liveNow ? [liveNow] : buildFights(chIdx);`;
const newF = `    const liveNow = liveFight(save, chIdx);
    const bossFights = liveNow ? [liveNow] : buildFights(chIdx);
    const tf = trashFight(chIdx);
    // 首领权重 1；沿途训练家权重 0.35（避免只针对 boss，路上掉太多）
    const fights = tf ? bossFights.map(f => ({ ...f, w: 1 })).concat([tf]) : bossFights;`;
let n = 0;
while (t.includes(oldF)) { t = t.replace(oldF, newF); n++; }

// obj 里按 f.w 加权
const oldObj = `      for (let i = 0; i < fights.length; i++) {
        const ss = sel.map(x => x.per[i].s).sort((a, b) => b - a);
        const w = [1, 0.7, 0.5, 0.35, 0.22, 0.12];
        for (let k = 0; k < w.length; k++) sum += (ss[k] || 0) * w[k];
      }`;
const newObj = `      for (let i = 0; i < fights.length; i++) {
        const ss = sel.map(x => x.per[i].s).sort((a, b) => b - a);
        const w = [1, 0.7, 0.5, 0.35, 0.22, 0.12];
        const fw = fights[i].w || 1;
        for (let k = 0; k < w.length; k++) sum += (ss[k] || 0) * w[k] * fw;
      }`;
if (t.includes(oldObj)) { t = t.replace(oldObj, newObj); console.log('模板: obj 已按 f.w 加权'); }

fs.writeFileSync(tp, t, 'utf8');
console.log('替换目标行次数:', n, '| trashFight:', t.includes('function trashFight'), '| fw:', t.includes('const fw ='));
