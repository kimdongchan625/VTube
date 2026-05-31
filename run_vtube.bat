@echo off
TITLE Web VTuber App Launcher
echo ==========================================
echo       Web VTuber App Starting...
echo ==========================================
echo.

:: Move to the absolute path of the project
cd /d "C:\Users\astro\vtube"

:: Check if node_modules exists
if not exist "node_modules\" (
    echo [INFO] First time setup: Installing libraries...
    call npm install --legacy-peer-deps
)

echo [INFO] Launching Vite server...
echo [HINT] Open http://localhost:5173 or the Network IP in your browser.
echo.

call npm run dev

pause
