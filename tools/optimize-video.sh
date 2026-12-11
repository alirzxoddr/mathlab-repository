#!/usr/bin/env bash
set -euo pipefail
if [ $# -lt 1 ]; then
  echo "Usage: ./optimize-video.sh input.mp4"
  exit 1
fi
INPUT="$1"
OUTPUT="${INPUT%.*}_mathlab_web.mp4"
ffmpeg -y -i "$INPUT"   -c:v libx264 -crf 26 -preset medium -pix_fmt yuv420p   -vf "scale='min(1280,iw)':-2,fps=30"   -c:a aac -b:a 96k   -movflags +faststart   "$OUTPUT"
echo "Done: $OUTPUT"
