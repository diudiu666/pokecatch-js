const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 1) 修复 rec 作用域
const oldRec = "const { picked, poolSize, openAll, restricted } = recommend(save, fights, chIdx);";
if (t.includes(oldRec)) {
  t = t.replace(oldRec, "const rec = recommend(save, fights, chIdx);\n    const { picked, poolSize, openAll, restricted } = rec;");
  console.log('已修复 rec 作用域');
} else {
  const m = t.match(/const \{ picked, poolSize[^}]*\} = recommend\([^)]*\);/);
  console.log('匹配情况:', m ? m[0] : '未找到');
}

// 2) 面板渲染异常捕获 + 上报
if (!t.includes('__pcsErr')) {
  t = t.replace('  btn.onclick = () => {', '  btn.onclick = () => { try {');
  // 找到该 onclick 的结尾（下一行可能是 };）
  t = t.replace(/(btn\.onclick = \(\) => \{ try \{[\s\S]*?)\n  \};/, "$1\n    } catch (e) { window.__pcsErr = String(e && e.message || e); } \n  };");
  console.log('onclick 已加 try/catch:', t.includes('__pcsErr'));
}

// 3) debug 上报渲染错误
if (!t.includes('panelErr:')) {
  t = t.replace("        ver: VERSION,", "        ver: VERSION,\n        panelErr: (function () { try { return window.__pcsErr || null; } catch (e) { return null; } })(),");
  console.log('debug 已加 panelErr');
}

t = t.replace('// @version      5.2.0', '// @version      5.2.1').replace("const VERSION = '5.2.0';", "const VERSION = '5.2.1';");
fs.writeFileSync(tp, t, 'utf8');
console.log('版本已升 5.2.1');
