const fs = require('fs');

const BLOCK = `
const CLASS_TYPES = (DATA.STORY && DATA.STORY.CLASS_TYPES) || {};
const trash = {};
const trashUnknown = {};
(DATA.STORY ? DATA.STORY.CHAPTERS : []).forEach((c, i) => {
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
});
`;

for (const f of ['audit.mjs', 'test_boss.mjs', 'verify_save.mjs']) {
  const p = 'D:/workspaces/pokecatch/' + f;
  let s = fs.readFileSync(p, 'utf8');

  // 用新的（带 unknown 的）块替换旧块
  s = s.replace(/const CLASS_TYPES = \(DATA\.STORY && DATA\.STORY\.CLASS_TYPES\) \|\| \{\};[\s\S]*?if \(types\.size\) trash\[i \+ 1\] = \[\.\.\.types\];\n\}\);/, BLOCK.trim());

  // 参数加 trashUnknown
  s = s.replace("'fam', 'trash', 'repOfType',", "'fam', 'trash', 'trashUnknown', 'repOfType',");
  s = s.replace("'eff', 'trash', 'repOfType',", "'eff', 'trash', 'trashUnknown', 'repOfType',");
  s = s.replace(/fn\(species, chapters, chart, eff, fam, trash, repOfType\)/g, 'fn(species, chapters, chart, eff, fam, trash, trashUnknown, repOfType)');
  s = s.replace(/fn\(species, chapters, chart, eff, trash, repOfType\)/g, 'fn(species, chapters, chart, eff, trash, trashUnknown, repOfType)');

  fs.writeFileSync(p, s, 'utf8');
  console.log(f, '->', s.includes('trashUnknown'));
}
