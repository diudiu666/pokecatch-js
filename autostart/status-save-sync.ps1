<#
  查看存档服务自启状态：计划任务状态 + 端口监听 + 进程 + 最近一次落盘时间。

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

function Resolve-TaskResult([int64]$c) {
  switch ($c) {
    0          { return '成功' }
    267009     { return '任务正在运行 (0x41301)' }
    267011     { return '尚未运行过 (0x41303)' }
    2147946720 { return '已在运行，本次守护触发被忽略 (0x800710E0)，正常' }
    2147942401 { return '上次执行失败、已被每分钟守护拉起 (0x800704C7)' }
    default    { return ('异常 (0x{0:X})' -f $c) }
  }
}

$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
  $info = Get-ScheduledTaskInfo -TaskName $taskName
  Write-Host "[task] ${taskName}: $($task.State)"
  Write-Host "       上次运行: $($info.LastRunTime)  $(Resolve-TaskResult $info.LastTaskResult)"
  Write-Host "       下次守护: $($info.NextRunTime)"
} else {
  Write-Host "[task] 未注册（执行 autostart\install-save-sync.ps1 注册）"
}

$listening = $false
try {
  $listening = (Test-NetConnection -ComputerName '127.0.0.1' -Port $Port -InformationLevel Quiet -WarningAction SilentlyContinue)
} catch {}

Write-Host ("[port] 127.0.0.1:$Port " + $(if ($listening) { '监听中' } else { '未监听' }))

$proc = Get-CimInstance Win32_Process -Filter "Name LIKE 'python%'" |
  Where-Object { $_.CommandLine -and $_.CommandLine -match 'save_sync\.py' }
if ($proc) {
  foreach ($p in $proc) { Write-Host "[proc] PID $($p.ProcessId): $($p.CommandLine)" }
} else {
  Write-Host '[proc] 没有 save_sync.py 进程'
}

if (Test-Path $live) {
  $f = Get-Item $live
  $age = [math]::Round(((Get-Date) - $f.LastWriteTime).TotalSeconds, 0)
  Write-Host "[file] live_save.json 更新于 $($f.LastWriteTime)（$([math]::Round($f.Length/1KB,1)) KB，$age 秒前）"
} else {
  Write-Host '[file] 还没有 live_save.json（游戏页面没推过存档）'
}
