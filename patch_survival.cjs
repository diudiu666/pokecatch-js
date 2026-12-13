const fs = require('fs');

// ---------- gen.mjs：每章「两次回复之间最多几场训练家战斗」 ----------
const gp = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(gp, 'utf8');

if (!g.includes('const needFights')) {
  const block = `
// 两次回复点之间最多的训练家战斗数（章节内的连续消耗要求）
const needFights = {};
d.STORY.CHAPTERS.forEach((c, i) => {
  let seg = 0, maxSeg = 0, heals = 0, total = 0;
  for (const s of c.steps || []) {
    if (s.kind === 'route') { seg += (s.trainers || 0); total += (s.trainers || 0); }
    else if (s.kind === 'trainer') { seg += 1; total += 1; }
    else if (s.kind === 'heal') { heals++; if (seg > maxSeg) maxSeg = seg; seg = 0; }
    else if (s.kind === 'gym') { if (seg > maxSeg) maxSeg = seg; seg = 0; }
  }
  if (seg > maxSeg) maxSeg = seg;
  needFights[i + 1] = { need: Math.max(1, maxSeg), total, heals };
});
`;
  g = g.replace('const cfg = {', block + '\nconst cfg = {');
  g = g.replace("JSON.stringify({ species, chapters, chart, fam, trashPool, trashUnknown, cfg })",
                "JSON.stringify({ species, chapters, chart, fam, trashPool, trashUnknown, needFights, cfg })");
  fs.writeFileSync(gp, g, 'utf8');
  console.log('gen.mjs: needFights 已加');
} else console.log('gen.mjs: 已有 needFights');

// ---------- 模板：续航模拟 + 推荐改进 ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

t = t.replace('const { species, chapters, chart, fam, trashPool, trashUnknown, cfg } = DATA;',
              'const { species, chapters, chart, fam, trashPool, trashUnknown, needFights, cfg } = DATA;');

if (!t.includes('function survivalOf')) {
  const anchor = '  // ---------- 用真实公式模拟胜率 ----------';
  const fn = [
    '  // ---------- 续航：无回复连打，能撑过几场 ----------',
    '  function survivalOf(team, chIdx, maxFights) {',
    '    const c = chapters[chIdx] || {};',
    '    const pool = (trashPool && trashPool[chIdx]) || [];',
    '    if (!pool.length || !team.length) return { fought: 0, wiped: false, left: team.length, need: 1 };',
    '    const lv = Math.max(5, c.ace || c.cap || 50);',
    '    const need = Math.max(1, ((needFights && needFights[chIdx]) || {}).need || 1);',
    '    const limit = maxFights || (need + 2);',
    '    let A = team.map(m => ({ id: m.id, lv: m.level, hp: maxHpOf(species[m.id][3][0], m.level, statMult(m), 1) }));',
    '    let fought = 0;',
    '    for (let f = 0; f < limit; f++) {',
    '      const foes = [];',
    '      for (let k = 0; k < 3; k++) {',
    '        const id = pool[(f * 3 + k) % pool.length];',
    '        if (!id || !species[id]) continue;',
    '        foes.push({ id, lv, hp: maxHpOf(species[id][3][0], lv, 1, 1) });',
    '      }',
    '      if (!foes.length) break;',
    '      let i = 0, j = 0, tn = 0;',
    '      while (i < A.length && j < foes.length && tn++ < 400) {',
    '        const a = A[i], b = foes[j];',
    '        const pa = species[a.id], pb = species[b.id];',
    '        const first = statOf(pa[3][5], a.lv, 1) >= statOf(pb[3][5], b.lv, 1);',
    '        const hA = () => { b.hp -= dmgOf(a.id, a.lv, b.id, b.lv, 1, 1, 1); };',
    '        const hB = () => { a.hp -= dmgOf(b.id, b.lv, a.id, a.lv, 1, 1, 1); };',
    '        if (first) { hA(); if (b.hp > 0) hB(); } else { hB(); if (a.hp > 0) hA(); }',
    '        if (a.hp <= 0) i++;',
    '        if (b.hp <= 0) j++;',
    '      }',
    '      if (j < foes.length) return { fought, wiped: true, left: 0, need };',
    '      A = A.slice(i);',
    '      fought++;',
    '    }',
    '    return { fought, wiped: false, left: A.length, need };',
    '  }',
    '',
    '',
  ].join('\n');
  t = t.replace(anchor, fn + anchor);
  console.log('模板: survivalOf 已加');
}

fs.writeFileSync(tp, t, 'utf8');
console.log('模板包含 survivalOf:', t.includes('function survivalOf'));
