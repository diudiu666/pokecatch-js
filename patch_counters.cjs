const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 1) 启动计数（能直接反映页面被刷新了几次）
if (!t.includes('pcs-loads')) {
  const anchor = "  const VERSION = '3.9.0';";
  const add = anchor + "\n" +
    "  // 页面加载计数：用于外部判断是否在反复刷新\n" +
    "  try { localStorage.setItem('pcs-loads', String((parseInt(localStorage.getItem('pcs-loads') || '0', 10) || 0) + 1)); } catch (e) {}\n";
  t = t.replace(anchor, add);
}

// 2) 换阵计数
if (!t.includes('pcs-swaps')) {
  t = t.replace("    saveState({ swapped: true, want: setOf(want) });",
    "    try { localStorage.setItem('pcs-swaps', String((parseInt(localStorage.getItem('pcs-swaps') || '0', 10) || 0) + 1)); } catch (e) {}\n" +
    "    saveState({ swapped: true, want: setOf(want) });");
}

// 3) debug 里带上计数与原始记录
if (!t.includes('loads: ')) {
  t = t.replace("        ver: VERSION,",
    "        ver: VERSION,\n        loads: (function () { return parseInt(localStorage.getItem('pcs-loads') || '0', 10) || 0; })(),\n        swaps: (function () { return parseInt(localStorage.getItem('pcs-swaps') || '0', 10) || 0; })(),\n        stRaw: (function () { try { return localStorage.getItem(LAST_KEY) || null; } catch (e) { return null; } })(),");
}

fs.writeFileSync(tp, t, 'utf8');
console.log('loads 计数:', t.includes('pcs-loads'), '| swaps 计数:', t.includes('pcs-swaps'), '| debug 字段:', t.includes('loads: '));
