@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [Ошибка] Node.js не установлен. Скачайте https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules\" call npm install

if not exist "dist\index.html" (
  echo Сборка...
  call npm run build
)

echo Локальный сервер (собранная версия)...
echo Браузер откроется на http://127.0.0.1:4173/
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:4173/"
call npm run preview -- --host 127.0.0.1 --port 4173
pause