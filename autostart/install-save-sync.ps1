<#
  存档服务开机自启（Windows 计划任务）

  作用：登录 Windows 后自动以 pythonw 静默启动 save_sync.py，
        监听 127.0.0.1:<Port>，接收篡改猴脚本每 20 秒推来的存档。
        任务异常退出会自动重试（每 1 分钟，最多 999 次），不弹黑窗口。

  用法：
      powershell -ExecutionPolicy Bypass -File autostart\install-save-sync.ps1
      powershell -ExecutionPolicy Bypass -File autostart\install-save-sync.ps1 -Port 8766
      powershell -ExecutionPolicy Bypass -File autostart\install-save-sync.ps1 -NoStart   # 只注册，不立即启动

  卸载：
      powershell -ExecutionPolicy Bypass -File autostart\uninstall-save-sync.ps1
#>
param(
  [int]$Port = 8766,
  [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
$taskName = 'PokeCatch-SaveSync'
$root = Split-Path -Parent $PSScriptRoot
$entry = Join-Path $root 'save_sync.py'
if (-not (Test-Path $entry)) { throw "未找到入口脚本: $entry" }

# 优先 pythonw.exe（无控制台窗口），没有就退化成 python.exe
$python = $null
$cmd = Get-Command python -ErrorAction SilentlyContinue
if ($cmd) {
  $cand = Join-Path (Split-Path -Parent $cmd.Source) 'pythonw.exe'
  if (Test-Path $cand) { $python = $cand } else { $python = $cmd.Source }
}
if (-not $python) { throw '未找到 Python，请先安装 Python 3 并加入 PATH' }

$user = "$env:USERDOMAIN\$env:USERNAME"

$action = New-ScheduledTaskAction -Execute $python `
  -Argument ('"{0}" {1}' -f $entry, $Port) `
  -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -MultipleInstances IgnoreNew `
  -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero)
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
  -Settings $settings -Principal $principal -Force `
  -Description "PokeCatch 存档接收服务 (save_sync.py, 127.0.0.1:$Port)，登录后自动启动" | Out-Null

Write-Host "[ok] 已注册计划任务 $taskName"
Write-Host "     python : $python"
Write-Host "     入口   : $entry $Port"
Write-Host "     触发   : $user 登录时"

function Test-Port([int]$p, [int]$timeoutMs = 500) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect('127.0.0.1', $p, $null, $null)
    if (-not $iar.AsyncWaitHandle.WaitOne($timeoutMs)) { return $false }
    $client.EndConnect($iar)
    return $true
  } catch { return $false } finally { $client.Close() }
}

if ($NoStart) {
  Write-Host '[skip] 未启动（-NoStart），下次登录会自动启动'
  return
}

Start-ScheduledTask -TaskName $taskName
$ok = $false
for ($i = 0; $i -lt 25; $i++) {
  Start-Sleep -Milliseconds 300
  if (Test-Port $Port) { $ok = $true; break }
}

if (-not $ok) {
  throw "任务已启动但 127.0.0.1:$Port 没有监听，请检查端口是否被占用或 Python 环境"
}

# 打一个 POST 探针，确认服务真的按协议应答
$pong = ''
try {
  $pong = (Invoke-WebRequest -UseBasicParsing -Method POST -Uri "http://127.0.0.1:$Port/ping" -Body '{}' -TimeoutSec 5).Content
} catch { $pong = "ERR: $($_.Exception.Message)" }

Write-Host "[ok] 服务已监听 127.0.0.1:$Port，探针返回: $pong"
Write-Host "[ok] 状态查询: Get-ScheduledTask -TaskName $taskName | Format-List State,Triggers"
