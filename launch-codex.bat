@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo [codex-graphite] Node.js 22 or newer is required: https://nodejs.org/
  exit /b 1
)
node "%~dp0scripts\launch-codex.mjs" %*
