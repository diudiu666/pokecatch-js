const fs = require('fs');

// ---------- gen.mjs：职业→属性改为按 sprite 查，查不到的显式记账 ----------
const gp = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(gp, 'utf8');

const oldBlock = g.match(/const CLASS_TYPES[\s\S]*?if \(types\.size\) trash\[i \+ 1\] = \[\.\.\.types\];\n\}\);/);
if (oldBlock && !g.includes('trashUnknown')) {
  const repl = `const CLASS_TYPES = (d.STORY && d.STORY.CLASS_TYPES) || {};
const trash = {};
const trashUnknown = {};
d.STORY.CHAPTERS.forEach((c, i) => {
  const types = new Set();
  const unknown = new Set();
  for (const s of c.steps || []) {
    if (s.kind !== 'route' || !s.classes) continue;
    for (const cl of s.classes) {
      const ty = CLASS_TYPES[cl];
      if (ty && ty.length) ty.forEach(t => types.add(t));
      else unknown.add(cl);
    }
  }
  if (types.size) trash[i + 1] = [...types];
  if (unknown.size) trashUnknown[i + 1] = [...unknown];
});`;
  g = g.replace(oldBlock[0], repl);
  g = g.replace("JSON.stringify({ species, chapters, chart, fam, trash, repOfType })",
                "JSON.stringify({ species, chapters, chart, fam, trash, trashUnknown, repOfType })");
  fs.writeFileSync(gp, g, 'utf8');
  console.log('gen.mjs: 按 sprite 查表 + 未知职业记账');
} else {
  console.log('gen.mjs: 已处理或无匹配');
}

// ---------- 模板：不再用 repOfType 造怪；等级优先用 ace ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

t = t.replace('const { species, chapters, chart, fam, trash, repOfType } = DATA;',
              'const { species, chapters, chart, fam, trash, trashUnknown, repOfType } = DATA;');

// 只保留「真实属性过滤」的路线战斗：没有属性数据的职业不再伪造代表怪
const oldTrash = t.match(/  \/\/ 沿途训练家：[\s\S]*?\n  \}\n/);
if (oldTrash && !t.includes('trashUnknown')) {
  const repl = `  // 沿途训练家：只用代码里真有属性数据的职业（CLASS_TYPES 按 sprite 命中），查不到的只记账不猜
  function trashFight(save, chIdx) {
    const types = (trash && trash[chIdx]) || null;
    const unknown = (trashUnknown && trashUnknown[chIdx]) || [];
    const c = chapters[chIdx] || {};
    const lv = Math.max(5, c.ace || Math.round((c.cap || 50) * 0.92));
    const foes = [];
    if (types) {
      for (const ty of types) {
        const id = repOfType && repOfType[ty];
        if (!id || !species[id] || foes.some(f => f.id === id)) continue;
        foes.push({ id, lv, sp: species[id] });
      }
    }
    if (!foes.length) return null;
    const tw = trashWeight(save, chIdx);
    return { i: chIdx, name: '沿途训练家', who: '', cap: c.cap || 100, r: c.r, foes,
      w: tw.w, trash: true, why: tw.why + (unknown.length ? ('；' + unknown.length + ' 个职业无属性数据已忽略') : '') };
  }
`;
  t = t.replace(oldTrash[0], repl);
  console.log('模板: trashFight 改为数据可用才用');
}

t = t.replace('// @version      4.6.0', '// @version      4.7.0').replace("const VERSION = '4.6.0';", "const VERSION = '4.7.0';");

fs.writeFileSync(tp, t, 'utf8');
console.log('模板含 trashUnknown:', t.includes('trashUnknown'));
