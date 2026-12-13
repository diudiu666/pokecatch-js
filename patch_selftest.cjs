const fs = require('fs');

// ---------- 模板：启动后静默渲染一次（不打开面板），用于自检 ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

if (!t.includes('__pcsSelfTest')) {
  const anchor = "  // 调试：带 #pcsdebug 打开页面时自动展开面板";
  const probe = [
    '  // 启动自检：静默跑一遍 render（不展开面板），任何渲染异常都会记录并回传',
    '  setTimeout(function () {',
    '    try {',
    '      window.__pcsSelfTest = true;',
    '      if (!panel.classList.contains(\'open\')) { render(); panel.classList.remove(\'open\'); }',
    '    } catch (e) { window.__pcsErr = String(e && e.message || e); }',
    '  }, 2500);',
    '',
    '',
  ].join('\n');
  t = t.replace(anchor, probe + anchor);
  fs.writeFileSync(tp, t, 'utf8');
  console.log('模板: 启动自检已加', t.includes('__pcsSelfTest'));
} else console.log('模板: 已有自检');

// ---------- 流水线：重启改为普通地址（不再为验收多开一个带 hash 的标签） ----------
const rp = 'D:/workspaces/pokecatch/release.ps1';
let r = fs.readFileSync(rp, 'utf8');
r = r.replace("Start-Process $chrome -ArgumentList 'https://pokecatch-online.app/#pcsdebug'",
              "Start-Process $chrome -ArgumentList 'https://pokecatch-online.app/'");
fs.writeFileSync(rp, r, 'utf8');
console.log('流水线: 启动地址已改回普通地址');

// 版本
let v = fs.readFileSync(tp, 'utf8');
v = v.replace('// @version      5.2.1', '// @version      5.2.2').replace("const VERSION = '5.2.1';", "const VERSION = '5.2.2';");
fs.writeFileSync(tp, v, 'utf8');
console.log('版本 -> 5.2.2');
