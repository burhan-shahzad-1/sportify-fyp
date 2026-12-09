@echo off
REM Starts the Sportify stack: API (3001), frontend (5173) and MediaMTX (1935/8888).
cd /d "%~dp0"
start "Sportify API" cmd /k "cd /d "%~dp0server" && npm run dev"
start "Sportify Frontend" cmd /k "cd /d "%~dp0" && npm run dev"
start "Sportify MediaMTX" cmd /k "cd /d "%~dp0" && npm run media:win"
echo Waiting for the frontend to start...
timeout /t 12 /nobreak >nul
start "" http://localhost:5173
