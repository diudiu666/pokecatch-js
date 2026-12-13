const fs = require('fs');
const p = 'D:/workspaces/pokecatch/test_boss.mjs';
let s = fs.readFileSync(p, 'utf8');

if (s.includes('招式选择回归')) { console.log('已有招式测试'); process.exit(0); }

s += `
// ---- 招式选择：控制招必须保留，弱招被淘汰 ----
console.log('\\n=== 招式选择回归 ===');
{
  const moves = id => (species[id] ? species[id][2] : []);
  const hasStatus = (id, st) => moves(id).some(m => m[4] === st);
  const bestPower = id => Math.max(0, ...moves(id).map(m => m[2] || 0));

  const cases = [
    ['妙蛙花(3) 带睡眠', hasStatus(3, 'sleep'), true],
    ['三合一磁怪(82) 带麻痹', hasStatus(82, 'paralysis'), true],
    ['巨沼怪(260) 带混乱', hasStatus(260, 'confusion'), true],
    ['耿鬼(94) 有高威力招', bestPower(94) >= 80, true],
  ];
  for (const [name, got, want] of cases) {
    console.log('  ' + name.padEnd(22) + (got === want ? '✅' : '❌') + '  (实际 ' + got + ')');
  }

  // 同一属性不应出现两招（覆盖优先）
  let dupTypes = 0;
  for (const id of [3, 82, 260, 94, 130, 254]) {
    const types = moves(id).filter(m => m[2] > 0).map(m => m[1]);
    if (types.length !== new Set(types).size) dupTypes++;
  }
  console.log('  同属性重复的精灵数: ' + dupTypes + (dupTypes === 0 ? ' ✅' : ' ❌'));

  // 控制招数量不超过 2
  let tooMany = 0;
  for (const id of [3, 82, 260, 94, 130, 254]) {
    const n = moves(id).filter(m => m[4] && m[5] >= 30).length;
    if (n > 2) tooMany++;
  }
  console.log('  控制招超过 2 个的精灵数: ' + tooMany + (tooMany === 0 ? ' ✅' : ' ❌'));
}
`;
fs.writeFileSync(p, s, 'utf8');
console.log('招式测试已追加');
