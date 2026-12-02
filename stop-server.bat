@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
set FOUND=
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8790" ^| findstr "LISTENING"') do (
  set PID=%%a
  set FOUND=1
  echo 正在结束进程 !PID! ...
  taskkill /F /PID !PID! >nul 2>&1
)
if not defined FOUND echo 8790 端口没有正在运行的服务。
if defined FOUND echo 已停止。
pause