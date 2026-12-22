@echo off
cd /d "%~dp0"
start "" http://localhost:8770
node studio.js serve
if errorlevel 1 timeout /t 4 >nul
