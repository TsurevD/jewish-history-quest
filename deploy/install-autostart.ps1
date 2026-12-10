<#
.SYNOPSIS
  Registers (or removes) automatic start of deploy/site-host.ps1 -Watch when the current
  user logs in to Windows. Uses a shortcut in the per-user Startup folder, so no admin
  rights are needed.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File deploy\install-autostart.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File deploy\install-autostart.ps1 -Uninstall
#>
param([switch]$Uninstall)

$startup  = [Environment]::GetFolderPath('Startup')
$lnkPath  = Join-Path $startup 'Jewish History Quest site.lnk'
$script   = Join-Path $PSScriptRoot 'site-host.ps1'
$psExe    = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

if ($Uninstall) {
    if (Test-Path $lnkPath) { Remove-Item -Force $lnkPath; Write-Host "removed $lnkPath" }
    else { Write-Host "nothing to remove ($lnkPath not found)" }
    Write-Host 'Note: already running server/tunnel/watcher processes are left running.'
    exit 0
}

$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($lnkPath)
$lnk.TargetPath = $psExe
$lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`" -Watch"
$lnk.WorkingDirectory = Split-Path -Parent $PSScriptRoot
$lnk.WindowStyle = 7   # minimized
$lnk.Description = 'Jewish History Quest: start :3000 server + Cloudflare tunnel and keep GitHub Pages redirect up to date'
$lnk.Save()
Write-Host "installed $lnkPath"
Write-Host "  -> $psExe $($lnk.Arguments)"
