@echo off
chcp 65001 >nul
cd /d %~dp0
echo 正在把 db.json 提交并推送到 GitHub / Gitee...
python publish.py
echo.
pause