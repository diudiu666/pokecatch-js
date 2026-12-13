const fs = require('fs');

// ---------- 1. gen.mjs：加入进化家族根 ----------
const gp = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(gp, 'utf8');
if (!g.includes('const fam = {}')) {
  const famBlock = [
    '',
    '// 进化家族根：与游戏 famHead 同义，同一进化链取最小 id 作根',
    'const parent = new Map();',
    'const findRoot = x => { let i = x; while (parent.has(i) && parent.get(i) !== i) i = parent.get(i); return i; };',
    'for (const [from, arr] of Object.entries(d.EVOLUTIONS || {})) {',
    '  const f = Number(from);',
    '  for (const e of arr || []) {',
    '    const to = Number(e.to);',
    '    const a = findRoot(f), b = findRoot(to);',
    '    if (a !== b) parent.set(Math.max(a, b), Math.min(a, b));',
    '  }',
    '}',
    'const fam = {};',
    'for (const p of d.POKEDEX) { const r = findRoot(p.id); if (r !== p.id) fam[p.id] = r; }',
    '',
  ].join('\n');
  g = g.replace('const json = JSON.stringify({ species, chapters, chart });',
    famBlock + 'const json = JSON.stringify({ species, chapters, chart, fam });');
  fs.writeFileSync(gp, g, 'utf8');
  console.log('gen.mjs: 已加入 fam');
} else {
  console.log('gen.mjs: 已有 fam');
}

// ---------- 2. 模板：解构 fam + 家族去重 ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 解构
t = t.replace('const { species, chapters, chart } = DATA;',
              'const { species, chapters, chart, fam } = DATA;\n  const famOf = id => (fam && fam[id]) || id;');

// 选人循环：按家族去重 + 已在队里的微加权
const oldLoop = [
  '    const picked = [];',
  '    const used = new Set();',
  '    while (picked.length < 6 && picked.length < scored.length) {',
  '      let best = null, bestV = -Infinity;',
  '      for (const cand of scored) {',
  '        if (used.has(cand.m.id)) continue;',
  '        const v = obj([...picked, cand]);',
  '        if (v > bestV) { bestV = v; best = cand; }',
  '      }',
  '      if (!best) break;',
  '      picked.push(best); used.add(best.m.id);',
  '    }',
].join('\n');

const newLoop = [
  '    const picked = [];',
  '    const usedId = new Set();',
  '    const usedFam = new Set();',
  '    const inTeam = new Set(save.team || []);',
  '    while (picked.length < 6 && picked.length < scored.length) {',
  '      let best = null, bestV = -Infinity;',
  '      for (const cand of scored) {',
  '        if (usedId.has(cand.m.uid)) continue;',
  '        const fk = famOf(cand.m.id);',
  '        if (usedFam.has(fk)) continue;            // 同一进化家族不能同队（游戏 holdsOne 规则）',
  '        // 已在队里的略微加权，避免无谓换人',
  '        const v = obj([...picked, cand]) * (inTeam.has(cand.m.uid) ? 1.02 : 1);',
  '        if (v > bestV) { bestV = v; best = cand; }',
  '      }',
  '      if (!best) break;',
  '      picked.push(best); usedId.add(best.m.uid); usedFam.add(famOf(best.m.id));',
  '    }',
].join('\n');

if (t.includes(oldLoop)) {
  t = t.replace(oldLoop, newLoop);
  console.log('模板: 选人循环已改为按家族去重');
} else {
  console.log('模板: 未匹配到选人循环');
}

fs.writeFileSync(tp, t, 'utf8');
