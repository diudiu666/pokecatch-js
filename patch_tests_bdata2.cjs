const fs = require('fs');

// 让三个测试脚本直接用发布产物里的数据（species/chart/chapters/fam 全部来自 BDATA）
for (const f of ['audit.mjs', 'test_boss.mjs', 'verify_save.mjs']) {
  const p = 'D:/workspaces/pokecatch/' + f;
  let s = fs.readFileSync(p, 'utf8');

  // 1) 删掉本地 species/chart/chapters/fam 构造，改从 BDATA 取
  const startMark = 'const species = {};';
  const endMark = '// 直接读构建产物里的 DATA';
  const i = s.indexOf(startMark);
  const j = s.indexOf(endMark);

  if (i >= 0 && j > i) {
    const replacement = `// 数据统一取构建产物（BDATA），避免测试脚本自带一套旧格式\n`;
    s = s.slice(0, i) + replacement + s.slice(j);

    // 在 BDATA 定义之后补上解构
    s = s.replace('const cfg = BDATA.cfg || {};',
      'const cfg = BDATA.cfg || {};\nconst species = BDATA.species;\nconst chart = BDATA.chart;\nconst chapters = BDATA.chapters;\nconst fam = BDATA.fam;\nconst famParent = null;');
    fs.writeFileSync(p, s, 'utf8');
    console.log(f, '-> 统一使用 BDATA');
  } else {
    console.log(f, '-> 未匹配构造块（可能已改）');
  }
}
