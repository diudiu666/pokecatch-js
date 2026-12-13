const fs = require('fs');
const p = 'D:/workspaces/pokecatch/release.ps1';
let s = fs.readFileSync(p, 'utf8');

if (s.includes('function Run-Git')) {
  console.log('已有 Run-Git');
  process.exit(0);
}

// 在 Step 函数后插入一个安全的 git 调用包装（避免 stderr 触发 Stop）
const anchor = `function Bad($msg)   { Write-Host "  [FAIL] $msg" -ForegroundColor Red; $script:fail++ }`;

const fn = anchor + `
# git 的进度输出走 stderr，在 ErrorActionPreference=Stop 下会被当成异常；
# 这里统一用 Continue + 捕获输出，只看退出码。
function Run-Git([string[]]$args) {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $out = & git @args 2>&1 | Out-String
  $code = $LASTEXITCODE
  $ErrorActionPreference = $prev
  return @{ Code = $code; Out = $out }
}`;

s = s.replace(anchor, fn);

// 替换第 10 步里的 git 调用
s = s.replace(`& git add -A
& git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
  Ok 'no file changes to commit'
} else {
  & git commit -m ("release v" + $builtVersion) | Out-Null
  if ($LASTEXITCODE -eq 0) { Ok ("committed: " + (& git log --oneline -1)) } else { Bad 'git commit failed' }
}`,
`$rAdd = Run-Git @('add','-A'); if ($rAdd.Code -ne 0) { Bad 'git add failed' }
$rDiff = Run-Git @('diff','--cached','--quiet')
if ($rDiff.Code -eq 0) {
  Ok 'no file changes to commit'
} else {
  $rCommit = Run-Git @('commit','-m',("release v" + $builtVersion))
  if ($rCommit.Code -eq 0) { $rLog = Run-Git @('log','--oneline','-1'); Ok ("committed: " + $rLog.Out.Trim()) } else { Bad 'git commit failed' }
}`);

s = s.replace(`$pushed = $false
for ($try = 1; $try -le 5; $try++) {
  & git push 2>&1 | Out-Null
  if ($LASTEXITCODE -eq 0) { $pushed = $true; Ok ("pushed to origin (attempt " + $try + ")"); break }
  Write-Host ("  [RETRY] push attempt " + $try + " failed, waiting...") -ForegroundColor Yellow
  Start-Sleep -Seconds (5 * $try)
}`,
`$pushed = $false
for ($try = 1; $try -le 5; $try++) {
  $rPush = Run-Git @('push')
  if ($rPush.Code -eq 0) { $pushed = $true; Ok ("pushed to origin (attempt " + $try + ")") ; break }
  Write-Host ("  [RETRY] push attempt " + $try + " failed, waiting...") -ForegroundColor Yellow
  Start-Sleep -Seconds (5 * $try)
}`);

s = s.replace(`$localSha = (& git rev-parse HEAD).Trim()
$remoteLine = & git ls-remote --heads origin main 2>&1
if ($LASTEXITCODE -eq 0 -and $remoteLine) {
  $remoteSha = ($remoteLine -split "\\s+")[0]`,
`$rRev = Run-Git @('rev-parse','HEAD')
$localSha = $rRev.Out.Trim()
$rRemote = Run-Git @('ls-remote','--heads','origin','main')
$remoteLine = $rRemote.Out.Trim()
if ($rRemote.Code -eq 0 -and $remoteLine) {
  $remoteSha = ($remoteLine -split "\\s+")[0]`);

fs.writeFileSync(p, s, 'utf8');
console.log('release.ps1: git 调用已包装', s.includes('function Run-Git'), s.includes('$rPush'));
