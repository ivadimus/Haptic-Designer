@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [Ошибка] Node.js не установлен.
  echo Скачайте: https://nodejs.org/ и запустите этот файл снова.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Установка зависимостей...
  call npm install
)

echo Запуск Haptic Designer...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:5173/"
call npm run dev
pause