const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

const start = t.indexOf("  // 调试：带 #pcstest 时把队伍轮换一位");
if (start >= 0) {
  const endMarker = "    }, 1500);\n  }\n";
  const end = t.indexOf(endMarker, start);
  if (end > 0) {
    t = t.slice(0, start) + t.slice(end + endMarker.length);
    console.log('已移除轮换钩子');
  } else {
    console.log('未找到钩子结尾');
  }
} else {
  console.log('没有轮换钩子');
}

fs.writeFileSync(tp, t, 'utf8');
console.log('残留 pcstest:', (t.match(/pcstest/g) || []).length);
console.log('保留 pcsdebug:', (t.match(/pcsdebug/g) || []).length);
