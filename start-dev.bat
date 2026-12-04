@echo off
cd /d C:\Users\roger\Downloads\conquest
npx vite --host 0.0.0.0 --port 5173 > dev.log 2>&1
exit /b
