@echo off
REM =========================================================================
REM MATHLAB Video Vault v5 — 1-Click Drag & Drop Video Locker + Uploader
REM Drag any 300MB math tutorial MP4/MKV onto this file!
REM Compresses + AES-128 Encrypts + Uploads directly to your Sharded Cloud Pool.
REM =========================================================================
if "%~1"=="" (
  echo Drag and drop a video file onto lock-and-upload.bat!
  pause
  exit /b 1
)
python "%~dp0mathlab_vault_cli.py" "%~1" --mode math --tier locked
pause
