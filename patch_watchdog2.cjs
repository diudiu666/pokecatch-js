const fs = require('fs');
const p = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(p, 'utf8');

const start = t.indexOf('function navWatchdog() {');
const endMark = 'setInterval(navWatchdog, 5000);';
const end = t.indexOf(endMark, start);
if (start < 0 || end < 0) { console.log('未定位'); process.exit(1); }

const newFn = `function navWatchdog() {
    // 后台标签/页面还在加载时不做判断，避免误判成“进不去游戏”
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    if (gameLoaded()) {
      try { sessionStorage.removeItem('pcs-nav-tries'); sessionStorage.removeItem('pcs-nav-at'); } catch (e) {}
      return;
    }
    const rb = retryButton();
    // 1) 游戏自己报了「加载失败」：点它的重试按钮（10 秒最多一次）
    if (rb) {
      if (Date.now() - lastRetryAt > 10000) {
        lastRetryAt = Date.now();
        try { rb.click(); navRetries++; window.__pcsRetries = navRetries; } catch (e) {}
      }
      return;
    }
    // 2) 页面都没加载完就再等等
    if (document.readyState !== 'complete') return;

    let tries = 0, lastAt = 0;
    try {
      tries = parseInt(sessionStorage.getItem('pcs-nav-tries') || '0', 10) || 0;
      lastAt = parseInt(sessionStorage.getItem('pcs-nav-at') || '0', 10) || 0;
    } catch (e) {}
    // 3) 兜底整页重载：首次 90 秒，之后指数退避，最多 10 分钟一次
    const wait = Math.min(600000, 90000 * Math.pow(2, tries));
    const since = Date.now() - Math.max(LOAD_AT, lastAt);
    if (since < wait) return;
    try {
      sessionStorage.setItem('pcs-nav-tries', String(tries + 1));
      sessionStorage.setItem('pcs-nav-at', String(Date.now()));
      localStorage.setItem('pcs-nav-reloads', String((parseInt(localStorage.getItem('pcs-nav-reloads') || '0', 10) || 0) + 1));
    } catch (e) {}
    navReloads++;
    try { location.reload(); } catch (e) {}
  }

  `;

t = t.slice(0, start) + newFn + t.slice(end);
t = t.replace('// @version      5.14.0', '// @version      5.14.1').replace("const VERSION = '5.14.0';", "const VERSION = '5.14.1';");
fs.writeFileSync(p, t, 'utf8');
console.log('看门狗已重写，版本 5.14.1');
