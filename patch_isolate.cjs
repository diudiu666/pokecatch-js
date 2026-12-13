const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 1) 自己的自动开关改成独立键，避免和篡改猴里残留的 3.2.0 共用
const before = t;
t = t.replace(/localStorage\.getItem\('pcs-auto-apply'\)/g, "localStorage.getItem('pcs-auto2')");
t = t.replace(/localStorage\.setItem\('pcs-auto-apply'/g, "localStorage.setItem('pcs-auto2'");
console.log('开关改造:', before !== t);

// 2) 启动时把旧实例的开关关掉，让它停止换阵/刷新
if (!t.includes('__pcsSilenced')) {
  t = t.replace("  pcsTrace('boot');",
    "  // 篡改猴里可能残留旧版脚本，关掉它的开关，避免两个实例互相覆盖\n" +
    "  try { localStorage.setItem('pcs-auto-apply', '0'); window.__pcsSilenced = true; } catch (e) {}\n" +
    "  pcsTrace('boot');");
}

// 3) 默认开启（保持之前的行为）：pcs-auto2 未设置时视为开
t = t.replace("const autoOn = () => localStorage.getItem('pcs-auto2') === '1';",
              "const autoOn = () => localStorage.getItem('pcs-auto2') !== '0';");

t = t.replace('// @version      4.3.0', '// @version      4.4.0').replace("const VERSION = '4.3.0';", "const VERSION = '4.4.0';");

fs.writeFileSync(tp, t, 'utf8');
console.log('隔离:', t.includes('__pcsSilenced'), '| 新键:', t.includes("'pcs-auto2'"), '| 默认开:', t.includes("!== '0'"));
console.log('autoOn 行:', (t.match(/const autoOn[^\n]*/) || [''])[0]);
