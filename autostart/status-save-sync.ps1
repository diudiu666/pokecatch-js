<#
  查看存档服务自启状态：计划任务状态 + 端口监听 + 最近一次落盘时间。

  用法：
      powershell -ExecutionPolicy Bypass -File autostart\status-save-sync.ps1
#>
param(
  [int]$Port = 8766
)

$ErrorActionPreference = 'Stop'
$taskName = 'PokeCatch-SaveSync'
$root = Split-Path -Parent $PSScriptRoot
$live = Join-Path $root 'live_save.json'

$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
  $info = Get-ScheduledTaskInfo -TaskName $taskName
  Write-Host "[task] ${taskName}: $($task.State)"
  Write-Host "       上次运行: $($info.LastRunTime)  结果: 0x$('{0:X}' -f $info.LastTaskResult)  下次: $($info.NextRunTime)"
} else {
  Write-Host "[task] 未注册（执行 autostart\install-save-sync.ps1 注册）"
}

$listening = $false
try {
  $listening = (Test-NetConnection -ComputerName '127.0.0.1' -Port $Port -InformationLevel Quiet -WarningAction SilentlyContinue)
} catch {}

Write-Host "[port] 127.0.0.1:$Port " + $(if ($listening) { '监听中' } else { '未监听' })

$proc = Get-CimInstance Win32_Process -Filter "Name LIKE 'python%'" |
  Where-Object { $_.CommandLine -and $_.CommandLine -match 'save_sync\.py' }
if ($proc) {
  foreach ($p in $proc) { Write-Host "[proc] PID $($p.ProcessId): $($p.CommandLine)" }
} else {
  Write-Host '[proc] 没有 save_sync.py 进程'
}

if (Test-Path $live) {
  $f = Get-Item $live
  Write-Host "[file] live_save.json 更新于 $($f.LastWriteTime)（$([math]::Round($f.Length/1KB,1)) KB）"
} else {
  Write-Host '[file] 还没有 live_save.json（游戏页面没推过存档）'
}
