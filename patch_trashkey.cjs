const fs = require('fs');

const OLD = (prefix) => `
const CLASS_TYPES = ${prefix}.STORY && ${prefix}.STORY.CLASS_TYPES || {};
const trash = {};
for (const c of (${prefix}.STORY ? ${prefix}.STORY.CHAPTERS : []) || []) {
  const types = new Set();
  for (const s of c.steps || []) {
    if (s.kind !== 'route' || !s.classes) continue;
    for (const cl of s.classes) for (const t of (CLASS_TYPES[cl] || [])) types.add(t);
  }
  if (types.size) trash[c.idx] = [...types];
}`;

const NEW = (prefix) => `
const CLASS_TYPES = (${prefix}.STORY && ${prefix}.STORY.CLASS_TYPES) || {};
const trash = {};
(${prefix}.STORY ? ${prefix}.STORY.CHAPTERS : []).forEach((c, i) => {
  const types = new Set();
  for (const s of c.steps || []) {
    if (s.kind !== 'route' || !s.classes) continue;
    for (const cl of s.classes) for (const t of (CLASS_TYPES[cl] || [])) types.add(t);
  }
  if (types.size) trash[i + 1] = [...types];
});`;

// gen.mjs
const gp = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(gp, 'utf8');
g = g.replace(
  /for \(const c of d\.STORY\.CHAPTERS\) \{\n  const types = new Set\(\);\n  for \(const s of c\.steps \|\| \[\]\) \{\n    if \(s\.kind !== 'route' \|\| !s\.classes\) continue;\n    for \(const cl of s\.classes\) for \(const t of \(CLASS_TYPES\[cl\] \|\| \[\]\)\) types\.add\(t\);\n  \}\n  if \(types\.size\) trash\[c\.idx\] = \[\.\.\.types\];\n\}/,
  `d.STORY.CHAPTERS.forEach((c, i) => {
  const types = new Set();
  for (const s of c.steps || []) {
    if (s.kind !== 'route' || !s.classes) continue;
    for (const cl of s.classes) for (const t of (CLASS_TYPES[cl] || [])) types.add(t);
  }
  if (types.size) trash[i + 1] = [...types];
});`
);
fs.writeFileSync(gp, g, 'utf8');
console.log('gen.mjs 修正:', g.includes('trash[i + 1]'));

// 三个测试脚本
for (const f of ['audit.mjs', 'test_boss.mjs', 'verify_save.mjs']) {
  const p = 'D:/workspaces/pokecatch/' + f;
  let s = fs.readFileSync(p, 'utf8');
  s = s.replace(
    /for \(const c of \(DATA\.STORY \? DATA\.STORY\.CHAPTERS : \[\]\) \|\| \[\]\) \{[\s\S]*?if \(types\.size\) trash\[c\.idx\] = \[\.\.\.types\];\n\}/,
    `(DATA.STORY ? DATA.STORY.CHAPTERS : []).forEach((c, i) => {
  const types = new Set();
  for (const s of c.steps || []) {
    if (s.kind !== 'route' || !s.classes) continue;
    for (const cl of s.classes) for (const t of (CLASS_TYPES[cl] || [])) types.add(t);
  }
  if (types.size) trash[i + 1] = [...types];
});`
  );
  fs.writeFileSync(p, s, 'utf8');
  console.log(f, '->', s.includes('trash[i + 1]'));
}
