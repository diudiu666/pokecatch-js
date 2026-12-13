const fs = require('fs');
const p = 'D:/workspaces/pokecatch/release.ps1';
let s = fs.readFileSync(p, 'utf8');

// 1) 删除第 0 步（网络检查 + 自动切 Clash 节点）
const startMarker = "Step '0. network (github)'";
const endMarker = "Step '1. sync endpoint'";
const i = s.indexOf(startMarker);
const j = s.indexOf(endMarker);
if (i >= 0 && j > i) {
  s = s.slice(0, i) + s.slice(j);
  console.log('已删除第 0 步');
} else {
  console.log('未找到第 0 步');
}

// 2) 删除 Test-GitHub 辅助函数
s = s.replace(/\nfunction Test-GitHub \{[\s\S]*?\n\}\n/, '\n');
console.log('Test-GitHub 残留:', (s.match(/Test-GitHub/g) || []).length);

// 3) 去掉堆在 Step 10 前的多余空行
s = s.replace(/\n{3,}/g, '\n\n');

fs.writeFileSync(p, s, 'utf8');
console.log('release.ps1 语法自检:');
