@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Instal Node.js 18 atau lebih baru dari https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Memasang dependency game...
  call npm install
  if errorlevel 1 (
    echo Gagal memasang dependency. Periksa koneksi internet lalu coba lagi.
    pause
    exit /b 1
  )
)
echo Menjalankan Grow a Garden Multiplayer...
call npm start
pause
