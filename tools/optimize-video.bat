@echo off
REM =========================================================================
REM MATHLAB Video Optimizer (Windows Drag & Drop)
REM Drag any 300MB math tutorial MP4 onto this .bat file!
REM Compresses size by ~4x-6x while keeping crisp math text + enables
REM HTTP Range FastStart (-movflags +faststart) for instant web streaming.
REM Requires FFmpeg installed (winget install Gyan.FFmpeg)
REM =========================================================================

if "%~1"=="" (
  echo Drag and drop a video file onto this script, or run:
  echo   optimize-video.bat my_lesson.mp4
  pause
  exit /b 1
)

set "INPUT=%~1"
set "OUTPUT=%~dpn1_mathlab_web.mp4"

echo Optimizing "%INPUT%" for MATHLAB streaming...
ffmpeg -y -i "%INPUT%" ^
  -c:v libx264 -crf 26 -preset medium -pix_fmt yuv420p ^
  -vf "scale='min(1280,iw)':-2,fps=30" ^
  -c:a aac -b:a 96k ^
  -movflags +faststart ^
  "%OUTPUT%"

if %errorlevel% neq 0 (
  echo.
  echo [ERROR] FFmpeg not found or failed. Install via: winget install Gyan.FFmpeg
  pause
  exit /b 1
)

echo.
echo [DONE] Saved optimized video: "%OUTPUT%"
pause
