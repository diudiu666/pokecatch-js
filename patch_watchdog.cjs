const fs = require('fs');
const p = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(p, 'utf8');

if (t.includes('navWatchdog')) { console.log('已有看门狗'); process.exit(0); }

const anchor = "  // ---------- 样式 ----------";
const block = [
  '  // ---------- 进不去游戏就自动重载（网络问题） ----------',
  '  let navReloads = 0;',
  '  const LOAD_AT = Date.now();',
  '',
  '  function gameLoaded() {',
  '    // 已经进入游戏：主界面/侧栏/队伍栏任意一个存在',
  '    if (document.querySelector(\'#topbar, #side, #team-rail\')) return true;',
  '    // 标题画面也算“加载成功”（等自动继续去点）',
  '    const btns = [...document.querySelectorAll(\'button\')];',
  '    return btns.some(b => {',
  '      const x = (b.textContent || \'\').trim();',
  '      return (x === \'继续\' || x === \'Continuer\') && b.offsetParent !== null;',
  '    });',
  '  }',
  '',
  '  function navWatchdog() {',
  '    if (gameLoaded()) {',
  '      try { sessionStorage.removeItem(\'pcs-nav-tries\'); sessionStorage.removeItem(\'pcs-nav-at\'); } catch (e) {}',
  '      return;',
  '    }',
  '    let tries = 0, lastAt = 0;',
  '    try {',
  '      tries = parseInt(sessionStorage.getItem(\'pcs-nav-tries\') || \'0\', 10) || 0;',
  '      lastAt = parseInt(sessionStorage.getItem(\'pcs-nav-at\') || \'0\', 10) || 0;',
  '    } catch (e) {}',
  '    const wait = Math.min(300000, 30000 * Math.pow(2, tries));   // 30s,60s,120s,240s,300s 封顶',
  '    const since = Date.now() - Math.max(LOAD_AT, lastAt);',
  '    if (since < wait) return;',
  '    try {',
  '      sessionStorage.setItem(\'pcs-nav-tries\', String(tries + 1));',
  '      sessionStorage.setItem(\'pcs-nav-at\', String(Date.now()));',
  '      localStorage.setItem(\'pcs-nav-reloads\', String((parseInt(localStorage.getItem(\'pcs-nav-reloads\') || \'0\', 10) || 0) + 1));',
  '    } catch (e) {}',
  '    navReloads++;',
  '    try { location.reload(); } catch (e) {}',
  '  }',
  '',
  '  setInterval(navWatchdog, 5000);',
  '',
  '',
].join('\n');

if (!t.includes(anchor)) { console.log('未找到锚点'); process.exit(1); }
t = t.replace(anchor, block + anchor);

// debug 上报重载次数
t = t.replace("        ver: VERSION,", "        ver: VERSION,\n        navReloads: (function () { try { return parseInt(localStorage.getItem('pcs-nav-reloads') || '0', 10) || 0; } catch (e) { return 0; } })(),");

t = t.replace('// @version      5.3.3', '// @version      5.3.4').replace("const VERSION = '5.3.3';", "const VERSION = '5.3.4';");
fs.writeFileSync(p, t, 'utf8');
console.log('看门狗已加:', t.includes('navWatchdog'), '| debug:', t.includes('navReloads:'));
