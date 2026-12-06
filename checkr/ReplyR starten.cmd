@echo off
rem ReplyR auf diesem PC starten. Fenster offen lassen, solange ReplyR benutzt wird.
cd /d "%~dp0app"
if not exist node_modules (
  echo Erster Start: Bausteine werden installiert ...
  call npm install
)
start "" cmd /c "timeout /t 4 >nul & start http://127.0.0.1:8231"
call npm start
pause
