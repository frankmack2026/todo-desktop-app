@echo off
chcp 65001 >nul
title 待办事项
echo 🚀 正在启动待办事项应用...
echo.
cd /d "%~dp0"
call npm start
pause
