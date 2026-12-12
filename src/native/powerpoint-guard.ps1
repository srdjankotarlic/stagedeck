# Started by the PowerPoint worker when it makes PowerPoint's editor
# transparent for a show. Windows ends the worker together with StageDeck, so
# if StageDeck ends unexpectedly during the show, the worker cannot show the
# editor again. This process waits for the worker to end and then shows every
# editor that is still transparent. The worker ends it when it exits normally.
param([int]$Worker)
function Write-Trace($name, $detail = '') {
  if ($env:STAGEDECK_TRACE) { try { [IO.File]::AppendAllText($env:STAGEDECK_TRACE, "$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) $name $detail`n") } catch {} }
}
try { $process = Get-Process -Id $Worker -ErrorAction Stop } catch { $process = $null }
# Load the window code while the show runs, not as it starts, so the editor
# shows within moments after the worker ends.
if ($process) { $null = $process.WaitForExit(3000) }
. (Join-Path $PSScriptRoot 'windows-display.ps1')
Write-Trace 'guard:waiting' $Worker
if ($process) { $process.WaitForExit() }
if (-not (Get-Process POWERPNT -ErrorAction SilentlyContinue)) { exit }
Write-Trace 'guard:revealed' ([PptDisplay]::RevealConcealed())
