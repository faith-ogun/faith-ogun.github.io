#!/bin/bash
# Render every explainer in src/Root.tsx and write the site's copy to public/assets/video.
#   ./render-all.sh            all of them
#   ./render-all.sh age-selection variformer     only these
# Masters are rendered at twice the composition size from full-quality frames, then
# scaled to 1920 x 1080, so the videos stay sharp on a Retina screen.
set -euo pipefail
cd "$(dirname "$0")"
OUT=../public/assets/video
TMP=$(mktemp -d)
if [ $# -gt 0 ]; then IDS=("$@"); else IDS=($(grep -o 'Composition id="[^"]*"' src/Root.tsx | cut -d'"' -f2)); fi
for id in "${IDS[@]}"; do
  npx remotion render src/index.ts "$id" "$TMP/$id.mp4" --scale=2 --image-format=jpeg --jpeg-quality=100 --crf=12 --log=error
  ffmpeg -y -loglevel error -i "$TMP/$id.mp4" -vf "scale=1920:1080:flags=lanczos" -an -c:v libx264 -preset slow -crf 19 -pix_fmt yuv420p -movflags +faststart "$OUT/$id.mp4"
  echo "$id"
done
rm -r "$TMP"
