const fs = require('fs');

// ---------- 模板：把 famOf 移进「关卡」区块，便于离线审计 ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

t = t.replace('const { species, chapters, chart, fam } = DATA;\n  const famOf = id => (fam && fam[id]) || id;',
              'const { species, chapters, chart, fam } = DATA;');

const marker = '  // ---------- 关卡 ----------';
if (t.includes(marker) && !t.includes('const famOf')) {
  t = t.replace(marker, marker + '\n  // 进化家族根（游戏 famHead 同义）\n  const famOf = id => (fam && fam[id]) || id;');
}
fs.writeFileSync(tp, t, 'utf8');
console.log('模板 famOf 位置:', t.includes('const famOf'));

// ---------- audit.mjs：补 fam 参数 ----------
const ap = 'D:/workspaces/pokecatch/audit.mjs';
let a = fs.readFileSync(ap, 'utf8');

if (!a.includes('const fam = {}')) {
  const famBlock = [
    '',
    'const famParent = new Map();',
    'const famFind = x => { let i = x; while (famParent.has(i) && famParent.get(i) !== i) i = famParent.get(i); return i; };',
    'for (const [from, arr] of Object.entries(DATA.EVOLUTIONS || {})) {',
    '  const f = Number(from);',
    '  for (const e of arr || []) {',
    '    const to = Number(e.to);',
    '    const p1 = famFind(f), p2 = famFind(to);',
    '    if (p1 !== p2) famParent.set(Math.max(p1, p2), Math.min(p1, p2));',
    '  }',
    '}',
    'const fam = {};',
    'for (const p of DATA.POKEDEX) { const r = famFind(p.id); if (r !== p.id) fam[p.id] = r; }',
    '',
  ].join('\n');
  a = a.replace('const eff = (atk, defs)', famBlock + 'const eff = (atk, defs)');
}

a = a.replace("const fn = new Function('species', 'chapters', 'chart', 'eff',",
              "const fn = new Function('species', 'chapters', 'chart', 'eff', 'fam',");
a = a.replace("const { buildFights, recommend } = fn(species, chapters, chart, eff);",
              "const { buildFights, recommend } = fn(species, chapters, chart, eff, fam);");

fs.writeFileSync(ap, a, 'utf8');
console.log('audit 已传 fam:', a.includes("'eff', 'fam'"));
