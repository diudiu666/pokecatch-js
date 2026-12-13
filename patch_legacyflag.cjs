const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// debug 暴露旧实例开关与自身开关，供流水线断言
if (!t.includes('legacyFlag:')) {
  t = t.replace("        ver: VERSION,",
    "        ver: VERSION,\n        legacyFlag: (function () { try { return localStorage.getItem('pcs-auto-apply'); } catch (e) { return null; } })(),\n        auto2: (function () { try { return localStorage.getItem('pcs-auto2'); } catch (e) { return null; } })(),");
}

t = t.replace('// @version      4.4.0', '// @version      4.5.0').replace("const VERSION = '4.4.0';", "const VERSION = '4.5.0';");

fs.writeFileSync(tp, t, 'utf8');
console.log('legacyFlag:', t.includes('legacyFlag:'), '| auto2:', t.includes('auto2:'));
