<#
  取消存档服务开机自启：删除计划任务，并结束正在跑的 save_sync.py 进程。

  用法：
      powershell -ExecutionPolicy Bypass -File autostart\uninstall-save-sync.ps1
      powershell -ExecutionPolicy Bypass -File autostart\uninstall-save-sync.ps1 -KeepRunning   # 只删任务，进程继续跑
#>
param(
  [switch]$KeepRunning
)

$ErrorActionPreference = 'Stop'
$taskName = 'PokeCatch-SaveSync'

$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
  Write-Host "[ok] 已删除计划任务 $taskName"
} else {
  Write-Host "[skip] 没有计划任务 $taskName"
}

if (-not $KeepRunning) {
  $procs = Get-CimInstance Win32_Process -Filter "Name LIKE 'python%'" |
    Where-Object { $_.CommandLine -and $_.CommandLine -match 'save_sync\.py' }
  if ($procs) {
    foreach ($p in $procs) {
      Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
      Write-Host "[ok] 已结束进程 $($p.ProcessId)"
    }
  } else {
    Write-Host '[skip] 没有正在运行的 save_sync.py'
  }
}
