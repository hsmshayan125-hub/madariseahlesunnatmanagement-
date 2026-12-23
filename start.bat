@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Pehle Node.js install karein: nodejs.org ^& pause ^& exit /b)
if not exist node_modules call npm install
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server.js
pause
