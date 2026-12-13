const fs = require('fs');
const p = 'D:/workspaces/pokecatch/release.ps1';
let s = fs.readFileSync(p, 'utf8');

if (s.includes('$buildChanged')) { console.log('已有变更检测'); process.exit(0); }

// 1) 部署步骤记录「构建是否变化」
s = s.replace(`Step '6. deploy to extension dir'
Copy-Item 'pokecatch-stage.user.js' $ext -Force`,
`Step '6. deploy to extension dir'
$prevHash = if (Test-Path $ext) { (Get-FileHash $ext).Hash } else { '' }
Copy-Item 'pokecatch-stage.user.js' $ext -Force`);

s = s.replace(`if ($h1 -eq $h2) { Ok ("hash match " + $h1.Substring(0,12) + " (" + (Get-Item $ext).Length + " bytes)") } else { Bad 'hash mismatch'; exit 1 }`,
`if ($h1 -eq $h2) { Ok ("hash match " + $h1.Substring(0,12) + " (" + (Get-Item $ext).Length + " bytes)") } else { Bad 'hash mismatch'; exit 1 }
$script:buildChanged = ($prevHash -ne $h2)
if ($script:buildChanged) { Ok 'extension content changed -> browser restart needed' } else { Ok 'extension content unchanged -> no restart' }`);

// 2) 第 7 步：仅在变化时重启
const oldStep7 = s.match(/Step '7\. restart browser to load new build'[\s\S]*?\{ Bad 'no fresh save: cannot confirm the new build is running'; exit 1 \}/);
if (!oldStep7) { console.log('未匹配第 7 步'); process.exit(1); }

const newStep7 = `Step '7. browser restart (only when build changed)'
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
}`;

s = s.replace(oldStep7[0], newStep7);

// 3) 第 9 步：未重启时不做 loads 稳定性断言（避免误报）
s = s.replace(`  if (($loads | Measure-Object -Maximum).Maximum -eq ($loads | Measure-Object -Minimum).Minimum) { Ok ("loads stable at " + $loads[0] + " (no reload loop)") } else { Bad ("page reloaded during check: loads " + ($loads -join ' -> ')) }`,
`  if (-not $script:buildChanged) {
    Ok ("loads = " + ($loads -join ' -> ') + " (no restart performed, informational)")
  } elseif (($loads | Measure-Object -Maximum).Maximum -eq ($loads | Measure-Object -Minimum).Minimum) {
    Ok ("loads stable at " + $loads[0] + " (no reload loop)")
  } else {
    Bad ("page reloaded during check: loads " + ($loads -join ' -> '))
  }`);

fs.writeFileSync(p, s, 'utf8');
console.log('变更检测:', s.includes('$buildChanged'), '| 跳过重启:', s.includes('browser left untouched'));
