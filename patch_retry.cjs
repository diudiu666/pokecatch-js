const fs = require('fs');
const p = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(p, 'utf8');

if (t.includes('retryButton')) { console.log('已有重试逻辑'); process.exit(0); }

const oldFn = `  function navWatchdog() {
    if (gameLoaded()) {
      try { sessionStorage.removeItem('pcs-nav-tries'); sessionStorage.removeItem('pcs-nav-at'); } catch (e) {}
      return;
    }`;

const newFn = `  // 游戏自带的「重试」按钮（加载失败时出现）
  function retryButton() {
    const btns = [...document.querySelectorAll('button')];
    return btns.find(b => {
      const x = (b.textContent || '').trim();
      if (x !== '重试' && x !== 'Réessayer') return false;
      return b.offsetParent !== null && !b.disabled;
    });
  }

  let lastRetryAt = 0;
  let navRetries = 0;

  function navWatchdog() {
    if (gameLoaded()) {
      try { sessionStorage.removeItem('pcs-nav-tries'); sessionStorage.removeItem('pcs-nav-at'); } catch (e) {}
      return;
    }
    // 优先点游戏自己的「重试」，比整页刷新更快也更温和
    const rb = retryButton();
    if (rb && Date.now() - lastRetryAt > 10000) {
      lastRetryAt = Date.now();
      try { rb.click(); navRetries++; window.__pcsRetries = navRetries; } catch (e) {}
      return;
    }`;

if (!t.includes(oldFn)) { console.log('未匹配 navWatchdog'); process.exit(1); }
t = t.replace(oldFn, newFn);

// debug 上报考重试次数
t = t.replace("        navReloads: (function () {", "        navRetries: (function () { try { return window.__pcsRetries || 0; } catch (e) { return 0; } })(),\n        navReloads: (function () {");

t = t.replace('// @version      5.3.4', '// @version      5.3.5').replace("const VERSION = '5.3.4';", "const VERSION = '5.3.5';");
fs.writeFileSync(p, t, 'utf8');
console.log('重试逻辑已加:', t.includes('retryButton'), '| debug:', t.includes('navRetries:'));
