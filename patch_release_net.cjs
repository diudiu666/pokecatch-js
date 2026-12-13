const fs = require('fs');
const p = 'D:/workspaces/pokecatch/release.ps1';
let s = fs.readFileSync(p, 'utf8');

if (s.includes('Step 0.')) { console.log('已有第 0 步'); process.exit(0); }

// 在网络检查前插入：GitHub 不通时自动切换 Clash Verge 节点
const net = `
function Test-GitHub {
  $r = Run-Git @('ls-remote', '--heads', 'origin', 'main')
  return $r.Code -eq 0
}
`;
s = s.replace("# git 的进度输出走 stderr", net + "\n# git 的进度输出走 stderr");

const step0 = `Step '0. network (github)'
if (Test-GitHub) {
  Ok 'github reachable'
} else {
  Write-Host '  github unreachable, switching Clash Verge node...' -ForegroundColor Yellow
  $nodeExe = $node
  foreach ($n in @('🇭🇰|香港-IEPL 01','🇭🇰|香港-IEPL 02','🇭🇰|香港-IEPL 03','🇭🇰|香港-中转 01')) {
    & $nodeExe (Join-Path $root 'clash_node.cjs') set '节点选择' $n 2>&1 | Out-Null
    Start-Sleep -Seconds 3
    if (Test-GitHub) { Ok ("switched to " + $n); break }
  }
  if (-not (Test-GitHub)) { Bad 'github still unreachable after switching nodes' }
}

Step '1. sync endpoint'`;

s = s.replace("Step '1. sync endpoint'", step0);
s = s.replace('RELEASE OK: build -> test -> guards -> deploy -> verify -> single instance',
              'RELEASE OK: build -> test -> guards -> deploy -> verify -> single instance -> commit -> push');
s = s.replace('RELEASE FAILED: ', 'RELEASE FAILED: ');

fs.writeFileSync(p, s, 'utf8');
console.log('第 0 步已加:', s.includes("Step '0. network"), '| 文案:', s.includes('-> commit -> push'));
