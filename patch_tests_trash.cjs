const fs = require('fs');

const TRASH = `
const CLASS_TYPES = (DATA.STORY && DATA.STORY.CLASS_TYPES) || {};
const trash = {};
for (const c of (DATA.STORY ? DATA.STORY.CHAPTERS : []) || []) {
  const types = new Set();
  for (const s of c.steps || []) {
    if (s.kind !== 'route' || !s.classes) continue;
    for (const cl of s.classes) for (const t of (CLASS_TYPES[cl] || [])) types.add(t);
  }
  if (types.size) trash[c.idx] = [...types];
}
const repOfType = {};
for (const t of Object.keys(DATA.TYPE_CHART)) {
  let best = null, bestD = 1e9;
  for (const p of DATA.POKEDEX) {
    if (!p.types || p.types[0] !== t) continue;
    if (p.legendary || p.mythical) continue;
    const bst = Object.values(p.stats).reduce((a, b) => a + b, 0);
    const dist = Math.abs(bst - 400);
    if (dist < bestD) { bestD = dist; best = p.id; }
  }
  if (best) repOfType[t] = best;
}
`;

for (const f of ['audit.mjs', 'test_boss.mjs', 'verify_save.mjs']) {
  const p = 'D:/workspaces/pokecatch/' + f;
  let s = fs.readFileSync(p, 'utf8');
  let changed = [];

  if (!s.includes('const repOfType = {}')) {
    const anchor = 'const eff = (atk, defs)';
    if (s.includes(anchor)) { s = s.replace(anchor, TRASH + '\n' + anchor); changed.push('trash'); }
  }

  if (s.includes("new Function('species', 'chapters', 'chart', 'eff', 'fam',")) {
    s = s.replace("new Function('species', 'chapters', 'chart', 'eff', 'fam',",
                  "new Function('species', 'chapters', 'chart', 'eff', 'fam', 'trash', 'repOfType',");
    changed.push('params');
  } else if (s.includes("new Function('species', 'chapters', 'chart', 'eff',")) {
    s = s.replace("new Function('species', 'chapters', 'chart', 'eff',",
                  "new Function('species', 'chapters', 'chart', 'eff', 'trash', 'repOfType',");
    changed.push('params(no-fam)');
  }

  s = s.replace(/fn\(species, chapters, chart, eff, fam\)/g, 'fn(species, chapters, chart, eff, fam, trash, repOfType)');
  s = s.replace(/fn\(species, chapters, chart, eff\)/g, 'fn(species, chapters, chart, eff, trash, repOfType)');

  fs.writeFileSync(p, s, 'utf8');
  console.log(f, '->', changed.join(',') || 'no change');
}
