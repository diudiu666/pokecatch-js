const fs = require('fs');

const BDATA_SNIPPET = `
// 直接读构建产物里的 DATA，保证测试的就是发布的数据
const BUILT = fs.readFileSync('pokecatch-stage.user.js', 'utf8');
const BDATA = JSON.parse(BUILT.match(/const DATA = (\\{[\\s\\S]*?\\});\\r?\\n/)[1]);
const trashPool = BDATA.trashPool || {};
const trashUnknown = BDATA.trashUnknown || {};
const cfg = BDATA.cfg || {};
`;

for (const f of ['audit.mjs', 'test_boss.mjs', 'verify_save.mjs']) {
  const p = 'D:/workspaces/pokecatch/' + f;
  let s = fs.readFileSync(p, 'utf8');

  // 用 BDATA 版替换掉旧的 trash/repOfType 构造块
  s = s.replace(/\/\/ 每章[^\n]*\nconst CLASS_TYPES[\s\S]*?if \(unknown\.size\) trashUnknown\[i \+ 1\] = \[\.\.\.unknown\];\n\}\);/, BDATA_SNIPPET.trim());
  s = s.replace(/const CLASS_TYPES[\s\S]*?if \(unknown\.size\) trashUnknown\[i \+ 1\] = \[\.\.\.unknown\];\n\}\);/, BDATA_SNIPPET.trim());
  // 去掉 repOfType 构造
  s = s.replace(/const repOfType = \{\};[\s\S]*?\n\}\n(?=const eff|const fam)/, '');

  // 参数名替换
  s = s.replace("'fam', 'trash', 'trashUnknown', 'repOfType',", "'fam', 'trashPool', 'trashUnknown', 'cfg',");
  s = s.replace("'eff', 'trash', 'trashUnknown', 'repOfType',", "'eff', 'trashPool', 'trashUnknown', 'cfg',");
  s = s.replace(/fn\(species, chapters, chart, eff, fam, trash, trashUnknown, repOfType\)/g, 'fn(species, chapters, chart, eff, fam, trashPool, trashUnknown, cfg)');
  s = s.replace(/fn\(species, chapters, chart, eff, trash, trashUnknown, repOfType\)/g, 'fn(species, chapters, chart, eff, trashPool, trashUnknown, cfg)');

  fs.writeFileSync(p, s, 'utf8');
  console.log(f, '| BDATA:', s.includes('const BDATA'), '| 参数:', s.includes("'trashPool'"), '| 残留 repOfType:', (s.match(/repOfType/g) || []).length);
}
