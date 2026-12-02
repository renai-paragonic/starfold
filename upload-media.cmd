@echo off
rem Copy paraclete\media\ to the droplet for the bot's alerts: see upload-media.ps1.
rem It runs upload-media.ps1 with the execution policy bypassed for this run only.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0upload-media.ps1" %*
set code=%ERRORLEVEL%
rem Run with no arguments (as from a double-click), keep the window open to read the result.
if "%~1"=="" pause
exit /b %code%
