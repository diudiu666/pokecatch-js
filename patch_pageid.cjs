const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 1) 每个页面实例一个 id（每次加载重新生成）
if (!t.includes('pcs-pageid')) {
  t = t.replace("  pcsTrace('boot');",
    "  try { if (!window.__pcsPageId) window.__pcsPageId = Math.random().toString(36).slice(2, 8); localStorage.setItem('pcs-pageid', window.__pcsPageId); } catch (e) {}\n  pcsTrace('boot');");
}

// 2) 换阵日志（环形，保留最近 20 条）
if (!t.includes('pcs-swap-log')) {
  t = t.replace("  function applyTeam(uids) {\n    pcsTrace('applyTeam');",
    "  function applyTeam(uids) {\n    pcsTrace('applyTeam');\n" +
    "    try {\n" +
    "      var lg = JSON.parse(localStorage.getItem('pcs-swap-log') || '[]');\n" +
    "      var sv0 = readSave() || {};\n" +
    "      lg.push({ at: Date.now(), page: window.__pcsPageId || '?', ch: (sv0.adv && sv0.adv.chapter != null) ? sv0.adv.chapter + 1 : null, from: (sv0.team || []).slice(), to: uids.slice() });\n" +
    "      if (lg.length > 20) lg = lg.slice(-20);\n" +
    "      localStorage.setItem('pcs-swap-log', JSON.stringify(lg));\n" +
    "    } catch (e) {}");
}

// 3) debug 带上 pageId 与换阵日志
if (!t.includes('pageId:')) {
  t = t.replace("        ver: VERSION,",
    "        ver: VERSION,\n        pageId: (function () { try { return window.__pcsPageId || null; } catch (e) { return null; } })(),\n        swapLog: (function () { try { return JSON.parse(localStorage.getItem('pcs-swap-log') || '[]'); } catch (e) { return null; } })(),");
}

t = t.replace('// @version      4.2.0', '// @version      4.3.0').replace("const VERSION = '4.2.0';", "const VERSION = '4.3.0';");

fs.writeFileSync(tp, t, 'utf8');
console.log('pageId:', t.includes('__pcsPageId'), '| swapLog:', t.includes('pcs-swap-log'), '| debug:', t.includes('pageId:'));
