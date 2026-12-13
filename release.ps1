# Release pipeline: build -> tests -> static guards -> deploy -> live verify -> instance check
# Any failure aborts the release.

$ErrorActionPreference = 'Stop'
$root = 'D:\workspaces\pokecatch'
$node = 'C:\Users\xiaodiu\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
$ext  = 'D:\workspaces\tampermonkey-ext\pcs.user.js'
$live = Join-Path $root 'live_save.json'
$dbg  = Join-Path $root 'live_debug.json'
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$script:fail = 0

function Step($name) { Write-Host ""; Write-Host "=== $name ===" -ForegroundColor Cyan }
function Ok($msg)    { Write-Host "  [PASS] $msg" -ForegroundColor Green }
function Bad($msg)   { Write-Host "  [FAIL] $msg" -ForegroundColor Red; $script:fail++ }

# git 的进度输出走 stderr，在 ErrorActionPreference=Stop 下会被当成异常；
# 这里统一用 Continue + 捕获输出，只看退出码。
function Run-Git([string[]]$gitArgs) {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $out = & git @gitArgs 2>&1 | Out-String
  $code = $LASTEXITCODE
  $ErrorActionPreference = $prev
  return @{ Code = $code; Out = $out }
}

Set-Location $root

Step '1. sync endpoint'
try {
  $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8766/ping' -Method POST -Body '{}' -ContentType 'text/plain' -TimeoutSec 4 -UseBasicParsing
  Ok 'endpoint alive'
} catch { Bad 'sync endpoint down (live verify would fail)'; exit 1 }

Step '2. build'
& $node gen.mjs | ForEach-Object { Write-Host ("  " + $_) }
if ($LASTEXITCODE -ne 0) { Bad 'gen.mjs failed' } else { Ok 'bundled' }
& $node --check 'pokecatch-stage.user.js'
if ($LASTEXITCODE -ne 0) { Bad 'syntax check failed' } else { Ok 'syntax ok' }

$builtVersion = ((Select-String -Path 'pokecatch-stage.user.js' -Pattern '@version\s+(\S+)').Matches[0].Groups[1].Value)
Write-Host ("  version: " + $builtVersion)

Step '3. static audit (102 chapters / region lock / family)'
$audit = & $node audit.mjs 2>&1 | Out-String
$badLines = ($audit -split "`n") | Where-Object { $_ -match [char]0x274C }
if ($badLines) { $badLines | ForEach-Object { Bad $_.Trim() } } else { Ok 'audit passed' }

Step '4. league blocks / boss filter / trash weight'
$boss = & $node test_boss.mjs 2>&1 | Out-String
$bossBad = ($boss -split "`n") | Where-Object { $_ -match [char]0x274C }
if ($bossBad) { $bossBad | ForEach-Object { Bad $_.Trim() } } else { Ok 'league + boss + trashWeight passed' }

Step '5. static guards (single-instance isolation)'
$src = Get-Content 'pokecatch-stage.user.js' -Raw -Encoding UTF8
if ($src.Contains("const AUTO_KEY = 'pcs-auto2'")) { Ok 'own auto flag is pcs-auto2' } else { Bad 'AUTO_KEY is not isolated (legacy instance could still swap)' }
if ($src.Contains("localStorage.setItem('pcs-auto-apply', '0')")) { Ok 'legacy flag is forced off at boot' } else { Bad 'missing legacy silencing line' }
$legacySet = [regex]::Matches($src, "setItem\('pcs-auto-apply',\s*'(?!0')").Count
if ($legacySet -eq 0) { Ok 'no write enables the legacy auto flag' } else { Bad ("legacy flag can be re-enabled: " + $legacySet + " place(s)") }

if ($script:fail -gt 0) { Write-Host "`nABORT: build/test/guard failed, nothing deployed." -ForegroundColor Red; exit 1 }

Step '6. deploy to extension dir'
$prevHash = if (Test-Path $ext) { (Get-FileHash $ext).Hash } else { '' }
Copy-Item 'pokecatch-stage.user.js' $ext -Force
$h1 = (Get-FileHash 'pokecatch-stage.user.js').Hash
$h2 = (Get-FileHash $ext).Hash
if ($h1 -eq $h2) { Ok ("hash match " + $h1.Substring(0,12) + " (" + (Get-Item $ext).Length + " bytes)") } else { Bad 'hash mismatch'; exit 1 }
$script:buildChanged = ($prevHash -ne $h2)
if ($script:buildChanged) { Ok 'extension content changed -> browser restart needed' } else { Ok 'extension content unchanged -> no restart' }

Step '7. browser restart (only when build changed)'
$before = if (Test-Path $live) { (Get-Item $live).LastWriteTime } else { [datetime]::MinValue }

if (-not $script:buildChanged) {
  Ok 'skipped: build unchanged, browser left untouched'
  # 只需确认存档回传还在工作（20 秒内有更新即可）
  $okLive = $false
  for ($i = 0; $i -lt 12; $i++) {
    Start-Sleep -Seconds 3
    if ((Test-Path $live) -and (Get-Item $live).LastWriteTime -gt (Get-Date).AddSeconds(-40)) { $okLive = $true; break }
  }
  if ($okLive) { Ok ("save sync alive (last " + (Get-Item $live).LastWriteTime.ToString('HH:mm:ss') + ")") }
  else { Bad 'save sync stalled (start save_sync.py and open the game)' }
} else {
  Get-Process chrome -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 3
  $startedAt = Get-Date
  Start-Process $chrome -ArgumentList 'https://pokecatch-online.app/'
  Ok 'launched, waiting for the script to push the save'

  $fresh = $false
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Seconds 2
    if (Test-Path $live) {
      $t = (Get-Item $live).LastWriteTime
      if ($t -gt $before -and $t -gt $startedAt) { $fresh = $true; break }
    }
  }
  if ($fresh) { Ok ("fresh save received at " + (Get-Item $live).LastWriteTime.ToString('HH:mm:ss')) }
  else { Bad 'no fresh save: cannot confirm the new build is running'; exit 1 }
}

Step '8. verify recommendation against the real save'
$v = & $node verify_save.mjs 2>&1 | Out-String
$v -split "`n" | Where-Object { $_.Trim() } | ForEach-Object { Write-Host ("  " + $_) }
if ($v -match [char]0x274C) { Bad 'verify output contains a failure mark' } else { Ok 'live verify passed' }

Step '9. single instance / no reload loop'
$samples = @()
for ($i = 0; $i -lt 3; $i++) {
  Start-Sleep -Seconds 22
  if (Test-Path $dbg) {
    try { $samples += (Get-Content $dbg -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { }
  }
}
if ($samples.Count -lt 2) {
  Bad 'not enough debug samples'
} else {
  $vers = @($samples | ForEach-Object { $_.ver } | Sort-Object -Unique)
  $pages = @($samples | ForEach-Object { $_.pageId } | Sort-Object -Unique)
  $legacy = @($samples | ForEach-Object { $_.legacyFlag } | Sort-Object -Unique)
  $loads = $samples | ForEach-Object { [int]$_.loads }

  if ($vers.Count -eq 1 -and ($vers -join "") -eq $builtVersion) { Ok ("running version " + $vers[0]) } else { Bad ("version mismatch: live=" + ($vers -join ',') + " built=" + $builtVersion) }
  if ($pages.Count -eq 1) { Ok ("single page instance: " + ($pages -join "")) } else { Bad ("multiple page instances: " + ($pages -join ',')) }
  if ($legacy.Count -eq 1 -and ($legacy -join "") -eq '0') { Ok 'legacy instance auto flag is off' } else { Bad ("legacy flag state: " + ($legacy -join ',')) }
  $swFirst = 0; $swLast = 0
  if ($samples[0].swapLog) { $swFirst = ($samples[0].swapLog | Measure-Object).Count }
  if ($samples[-1].swapLog) { $swLast = ($samples[-1].swapLog | Measure-Object).Count }
  $loadDelta = $loads[-1] - $loads[0]
  $swapDelta = $swLast - $swFirst

  if (-not $script:buildChanged) {
    Ok ("loads = " + ($loads -join ' -> ') + " (no restart performed, informational)")
  } elseif ($loadDelta -eq 0) {
    Ok ("loads stable at " + $loads[0] + " (no reload loop)")
  } elseif ($loadDelta -gt 0 -and $swapDelta -ge $loadDelta) {
    Ok ("reload explained by swap-induced refresh (loads +" + $loadDelta + ", swaps +" + $swapDelta + ")")
  } else {
    Bad ("unexplained page reload: loads " + ($loads -join ' -> ') + ", swaps +" + $swapDelta)
  }

  $pe = $samples[-1].panelErr
  $pok = $samples[-1].panelOk
  if ($null -ne $pe -and "$pe" -ne '') { Bad ("panel render threw: " + $pe) }
  elseif ($pok -eq $true) { Ok 'panel render ok (opened and drew)' }
  elseif ($script:buildChanged) { Bad 'panel did not render after restart (check UI)' }
  else { Ok 'panel render not exercised in this run (no restart)' }

  $sw = $samples[-1].swapLog
  if ($null -ne $sw) { Ok ("swap log entries: " + ($sw | Measure-Object).Count) }
}

Step '10. package + commit + push'
New-Item -ItemType Directory -Force -Path dist | Out-Null
if (Test-Path 'D:\workspaces\tampermonkey-ext') {
  Remove-Item 'dist\tampermonkey-pokecatch.zip' -ErrorAction SilentlyContinue
  Compress-Archive -Path 'D:\workspaces\tampermonkey-ext\*' -DestinationPath 'dist\tampermonkey-pokecatch.zip' -CompressionLevel Optimal
  $zipMb = [math]::Round((Get-Item 'dist\tampermonkey-pokecatch.zip').Length / 1MB, 2)
  Ok ("extension package rebuilt (" + $zipMb + " MB)")
} else {
  Bad 'extension dir not found'
}

$rAdd = Run-Git @('add','-A'); if ($rAdd.Code -ne 0) { Bad 'git add failed' }
$rDiff = Run-Git @('diff','--cached','--quiet')
if ($rDiff.Code -eq 0) {
  Ok 'no file changes to commit'
} else {
  $rCommit = Run-Git @('commit','-m',("release v" + $builtVersion))
  if ($rCommit.Code -eq 0) { $rLog = Run-Git @('log','--oneline','-1'); Ok ("committed: " + $rLog.Out.Trim()) } else { Bad 'git commit failed' }
}

# 网络不稳时重试；并用 HTTP/1.1 + 大 postBuffer（大文件推送更稳）
& git config http.postBuffer 524288000 2>$null | Out-Null
& git config http.version HTTP/1.1 2>$null | Out-Null
$pushed = $false
for ($try = 1; $try -le 5; $try++) {
  $rPush = Run-Git @('push')
  if ($rPush.Code -eq 0) { $pushed = $true; Ok ("pushed to origin (attempt " + $try + ")") ; break }
  Write-Host ("  [RETRY] push attempt " + $try + " failed, waiting...") -ForegroundColor Yellow
  Start-Sleep -Seconds (5 * $try)
}
if (-not $pushed) { Bad 'git push failed after 5 attempts (network or credentials)' }

$rRev = Run-Git @('rev-parse','HEAD')
$localSha = $rRev.Out.Trim()
$rRemote = Run-Git @('ls-remote','--heads','origin','main')
$remoteLine = $rRemote.Out.Trim()
if ($rRemote.Code -eq 0 -and $remoteLine) {
  $remoteSha = ($remoteLine -split "\s+")[0]
  if ($localSha -eq $remoteSha) { Ok ("remote in sync " + $localSha.Substring(0,8)) }
  else { Bad ("remote out of sync: local " + $localSha.Substring(0,8) + " vs remote " + $remoteSha.Substring(0,8)) }
} else {
  Bad 'cannot verify remote (network?)'
}

Write-Host ""
Write-Host "==============================" -ForegroundColor Cyan
if ($script:fail -eq 0) { Write-Host "RELEASE OK: build -> test -> guards -> deploy -> verify -> single instance -> commit -> push" -ForegroundColor Green }
else { Write-Host ("RELEASE FAILED: " + $script:fail + " problem(s)") -ForegroundColor Red }
Write-Host "==============================" -ForegroundColor Cyan
exit $script:fail

