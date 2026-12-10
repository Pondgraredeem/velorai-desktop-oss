@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" goto missing
if not exist "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\primary-runtime\runtime.json" goto missing
set ELECTRON_RUN_AS_NODE=
start "" "%~dp0node_modules\electron\dist\electron.exe" "%CD%"
exit /b 0
:missing
echo Missing local runtime. See README.md.
pause
exit /b 1
