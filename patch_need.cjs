const fs = require('fs');

for (const f of ['audit.mjs', 'test_boss.mjs', 'verify_save.mjs']) {
  const p = 'D:/workspaces/pokecatch/' + f;
  let s = fs.readFileSync(p, 'utf8');

  if (!s.includes('const needFights = BDATA')) {
    s = s.replace('const cfg = BDATA.cfg || {};',
                  'const cfg = BDATA.cfg || {};\nconst needFights = BDATA.needFights || {};');
  }
  s = s.replace("'trashPool', 'trashUnknown', 'cfg',", "'trashPool', 'trashUnknown', 'needFights', 'cfg',");
  s = s.replace(/fn\(species, chapters, chart, eff, fam, trashPool, trashUnknown, cfg\)/g,
                'fn(species, chapters, chart, eff, fam, trashPool, trashUnknown, needFights, cfg)');

  fs.writeFileSync(p, s, 'utf8');
  console.log(f, '| needFights:', s.includes('const needFights = BDATA'), '| 参数:', s.includes("'needFights'"));
}
