const fs = require('fs');
const p = 'D:/workspaces/pokecatch/release.ps1';
let s = fs.readFileSync(p, 'utf8');

if (s.includes('PUSH_RETRY')) {
  console.log('已有重试逻辑');
  process.exit(0);
}

const oldPush = `& git push 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) { Ok 'pushed to origin' } else { Bad 'git push failed (check network/credentials)' }`;

const newPush = `# 网络不稳时重试；并用 HTTP/1.1 + 大 postBuffer（大文件推送更稳）
& git config http.postBuffer 524288000 2>$null | Out-Null
& git config http.version HTTP/1.1 2>$null | Out-Null
$pushed = $false
for ($try = 1; $try -le 5; $try++) {
  & git push 2>&1 | Out-Null
  if ($LASTEXITCODE -eq 0) { $pushed = $true; Ok ("pushed to origin (attempt " + $try + ")"); break }
  Write-Host ("  [RETRY] push attempt " + $try + " failed, waiting...") -ForegroundColor Yellow
  Start-Sleep -Seconds (5 * $try)
}
if (-not $pushed) { Bad 'git push failed after 5 attempts (network or credentials)' }`;

if (!s.includes(oldPush)) { console.log('未匹配 push 段'); process.exit(1); }
s = s.replace(oldPush, newPush);
fs.writeFileSync(p, s, 'utf8');
console.log('release.ps1: 推送已加重试');
