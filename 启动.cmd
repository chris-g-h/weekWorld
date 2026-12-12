@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "node_modules" (
  echo 首次运行，正在安装依赖，请稍候...
  call npm install
)

echo 正在启动开发服务器，浏览器会自动打开 http://127.0.0.1:5178/
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 5; Start-Process 'http://127.0.0.1:5178/'"

call npm run dev
pause