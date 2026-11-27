@echo off
set PATH=%LOCALAPPDATA%\Programs\nodejs;C:\Users\kamen\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin;%PATH%
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$me=$PID; Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $me -and $_.CommandLine -and $_.CommandLine -match 'dimamic island for windows' -and $_.Name -match '^(node|electron)\.exe$' } | ForEach-Object { taskkill /pid $_.ProcessId /t /f 2>$null | Out-Null }"
timeout /t 1 /nobreak >nul
start "Island" /min cmd /c "npm run dev"
