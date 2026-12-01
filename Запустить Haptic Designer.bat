@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo  Haptic Designer — запуск через локальный сервер
echo  (файл index.html двойным щелчком НЕ работает)
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [Ошибка] Не найден Node.js.
  echo Установите с https://nodejs.org/ и запустите этот файл снова.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Установка зависимостей...
  call npm install
  if errorlevel 1 (
    echo [Ошибка] npm install не удался.
    pause
    exit /b 1
  )
)

echo Сервер: http://127.0.0.1:5173/
echo Окно можно свернуть; закрытие окна остановит приложение.
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://127.0.0.1:5173/"

call npm run dev -- --host 127.0.0.1 --port 5173
pause