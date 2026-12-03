@echo off
chcp 65001 >nul
title 引擎浏览器 - 开发环境启动

echo ============================================
echo   引擎浏览器 开发环境
echo ============================================
echo.

cd /d "%~dp0"

echo [1/2] 启动后端服务 (端口 8000)...
start "引擎浏览器-后端" cmd /k "cd /d %~dp0backend && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

echo [2/2] 启动前端服务 (端口 5173)...
start "引擎浏览器-前端" cmd /k "cd /d %~dp0 && npm run dev -w client"

echo.
echo 前端: http://localhost:5173
echo 后端: http://localhost:8000/api/health
echo.
echo 两个窗口已分别打开，关闭对应窗口即可停止服务。
echo.
pause
