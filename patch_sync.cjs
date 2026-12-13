const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

if (t.includes('pcsSync')) {
  console.log('已有同步逻辑');
  process.exit(0);
}

const block = [
  "  // ---------- 存档外发（只发到本机 127.0.0.1，便于外部自动读取） ----------",
  "  const PLAYER_TAG = (() => {",
  "    try { const s = readSave(); return s && s.trainer ? (s.trainer.name || '') : ''; } catch (e) { return ''; }",
  "  })();",
  "  let pcsSyncLast = 0;",
  "  function pcsSync(force) {",
  "    if (localStorage.getItem('pcs-sync') === '0') return;",
  "    const now = Date.now();",
  "    if (!force && now - pcsSyncLast < 20000) return;",
  "    pcsSyncLast = now;",
  "    try {",
  "      const raw = localStorage.getItem('gachamon-save-v1');",
  "      if (!raw) return;",
  "      fetch('http://127.0.0.1:8766/save', {",
  "        method: 'POST', mode: 'no-cors', body: raw,",
  "        headers: { 'Content-Type': 'text/plain' },",
  "      }).catch(function () {});",
  "    } catch (e) {}",
  "  }",
  "  pcsSync(true);",
  "  setInterval(function () { pcsSync(false); }, 20000);",
  "  window.addEventListener('pagehide', function () { pcsSync(true); });",
  "",
].join('\n');

t = t.replace('  setTimeout(autoContinue, 800);', block + '  setTimeout(autoContinue, 800);');
fs.writeFileSync(tp, t, 'utf8');
console.log('已加入存档外发:', t.includes('pcsSync'));
