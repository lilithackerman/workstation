@echo off
chcp 65001 >nul
title 像素工作台 - 本地服务
cd /d "%~dp0"
if not exist "server\index.js" (
  echo 未找到 server\index.js，请先解压完整源码。
  pause
  exit /b 1
)
echo ============================================
echo   像素工作台  Pixel Workstation
echo   地址   http://127.0.0.1:8790/
echo   数据   server\data\db.json
echo   文档   content\articles 与 content\plans
echo   停止   关闭本窗口，或运行 stop-server.bat
echo ============================================
echo.

REM 端口已被监听：先判断是不是「本工作台自己」
netstat -ano | findstr ":8790" | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 (
  curl.exe -s --max-time 2 http://127.0.0.1:8790/api/health 2>nul | findstr /C:"pixel-workstation" >nul
  if not errorlevel 1 (
    echo 服务已经在运行，正在打开浏览器……
    start "" http://127.0.0.1:8790/
    timeout /t 2 >nul
    exit /b 0
  )
  echo [提示] 8790 端口被其它程序占用（不是像素工作台）。
  echo        可以运行 stop-server.bat 清理占用，或临时换端口启动：
  echo          set WS_PORT=8791 ^&^& node server\index.js
  echo.
  echo 当前占用 8790 的进程：
  netstat -ano ^| findstr ":8790" ^| findstr "LISTENING"
  pause
  exit /b 1
)

start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:8790/"
node server\index.js
echo.
echo 服务已退出。
pause
