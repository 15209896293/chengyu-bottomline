@echo off
chcp 65001 >nul
title 城域底线 - 离线演示版
echo ============================================
echo   城域底线 · 城市生命线压测诊断系统
echo   离线演示版启动器
echo ============================================
echo.
cd /d "%~dp0"
echo 启动本地服务: http://127.0.0.1:8080/chengyu-bottomline/
echo 关闭窗口即停止服务
echo.
python -X utf8 dashboard\scripts\serve_offline.py
pause
