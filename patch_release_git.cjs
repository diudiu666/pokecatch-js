const fs = require('fs');
const p = 'D:/workspaces/pokecatch/release.ps1';
let s = fs.readFileSync(p, 'utf8');

if (s.includes("Step '10.")) {
  console.log('已有第 10 步');
  process.exit(0);
}

const anchor = `Write-Host ""
Write-Host "==============================" -ForegroundColor Cyan`;

const block = `Step '10. package + commit + push'
New-Item -ItemType Directory -Force -Path dist | Out-Null
if (Test-Path 'D:\\workspaces\\tampermonkey-ext') {
  Remove-Item 'dist\\tampermonkey-pokecatch.zip' -ErrorAction SilentlyContinue
  Compress-Archive -Path 'D:\\workspaces\\tampermonkey-ext\\*' -DestinationPath 'dist\\tampermonkey-pokecatch.zip' -CompressionLevel Optimal
  $zipMb = [math]::Round((Get-Item 'dist\\tampermonkey-pokecatch.zip').Length / 1MB, 2)
  Ok ("extension package rebuilt (" + $zipMb + " MB)")
} else {
  Bad 'extension dir not found'
}

& git add -A
& git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
  Ok 'no file changes to commit'
} else {
  & git commit -m ("release v" + $builtVersion) | Out-Null
  if ($LASTEXITCODE -eq 0) { Ok ("committed: " + (& git log --oneline -1)) } else { Bad 'git commit failed' }
}

& git push 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) { Ok 'pushed to origin' } else { Bad 'git push failed (check network/credentials)' }

$localSha = (& git rev-parse HEAD).Trim()
$remoteLine = & git ls-remote --heads origin main 2>&1
if ($LASTEXITCODE -eq 0 -and $remoteLine) {
  $remoteSha = ($remoteLine -split "\\s+")[0]
  if ($localSha -eq $remoteSha) { Ok ("remote in sync " + $localSha.Substring(0,8)) }
  else { Bad ("remote out of sync: local " + $localSha.Substring(0,8) + " vs remote " + $remoteSha.Substring(0,8)) }
} else {
  Bad 'cannot verify remote (network?)'
}

`;

s = s.replace(anchor, block + anchor);
fs.writeFileSync(p, s, 'utf8');
console.log('release.ps1: 已加第 10 步（打包 + 提交 + 推送）');
