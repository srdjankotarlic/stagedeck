@echo off
rem Pass -NoPause for unattended installs, e.g. Install-StageDeck.cmd -NoPause
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0Instaliraj-StageDeck.ps1" %*
exit /b %errorlevel%
