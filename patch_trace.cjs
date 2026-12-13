const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

if (!t.includes('pcs-trace')) {
  const anchor = "  const VERSION = '4.0.0';";
  const add = anchor + "\n" +
    "  // 痕迹：记录刷新前最后执行的动作，用于判断是谁触发了刷新\n" +
    "  function pcsTrace(msg) { try { localStorage.setItem('pcs-trace', msg + '@' + Date.now()); } catch (e) {} }\n" +
    "  pcsTrace('boot');\n";
  t = t.replace(anchor, add);
}

// 关键动作打点
t = t.replace('  function applyTeam(uids) {', "  function applyTeam(uids) {\n    pcsTrace('applyTeam');");
t = t.replace('  function restoreTeam() {', "  function restoreTeam() {\n    pcsTrace('restoreTeam');");
t = t.replace('  function autoTick(dry) {', "  function autoTick(dry) {\n    pcsTrace('tick');");

// debug 输出痕迹
if (!t.includes("trace:")) {
  t = t.replace("        ver: VERSION,", "        ver: VERSION,\n        trace: (function () { try { return localStorage.getItem('pcs-trace'); } catch (e) { return null; } })(),");
}

fs.writeFileSync(tp, t, 'utf8');
console.log('trace 已加:', t.includes('pcsTrace'), '| debug:', t.includes('trace:'));
