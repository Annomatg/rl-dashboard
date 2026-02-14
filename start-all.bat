@echo off
REM Start both Backend and Frontend servers
echo Starting RLTraining Backend and Frontend...

REM Get the directory where this batch file is located
set SCRIPT_DIR=%~dp0

REM Start backend in a new window
start "RLTraining Backend" cmd /k "cd /d "%SCRIPT_DIR%" && call python\venv\Scripts\activate.bat && cd backend && echo Starting Backend on http://localhost:8000 && echo API Docs: http://localhost:8000/docs && uvicorn main:app --reload --port 8000"

REM Wait a moment for backend to initialize
timeout /t 3 /nobreak >nul

REM Start frontend in a new window
start "RLTraining Frontend" cmd /k "cd /d "%SCRIPT_DIR%frontend" && echo Starting Frontend on http://localhost:5173 && timeout /t 2 /nobreak >nul && start http://localhost:5173 && npm run dev"

echo.
echo Both servers are starting in separate windows...
echo Backend: http://localhost:8000
echo Frontend: http://localhost:5173
echo.
echo Close the individual server windows to stop them.
pause
