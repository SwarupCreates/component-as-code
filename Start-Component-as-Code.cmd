@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "try { $app = Invoke-RestMethod -Uri 'http://127.0.0.1:4317/package.json' -TimeoutSec 3; if ($app.name -eq 'component-as-code') { exit 0 } } catch {}; exit 1"
if not errorlevel 1 (
  echo Component as Code is already running on port 4317.
  start "" "http://127.0.0.1:4317/"
  exit /b 0
)

if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call npm.cmd run dev -- --open
if errorlevel 1 goto failed
exit /b 0

:failed
echo Could not start Component as Code. Check the error above.
pause
exit /b 1
