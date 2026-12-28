#!/bin/sh
# Puts the game into the app: one page and the nature loops. Run before every Xcode build (needs only python3).
set -e
cd "$(dirname "$0")"
GAME=../prototypes/quiet-night
rm -rf Shimmer/Web && mkdir -p Shimmer/Web
python3 "$GAME/build-offline.py" font/nunito-latin-800-normal.woff2 Shimmer/Web/Shimmer.html --app
cp "$GAME"/nature/*.mp3 "$GAME"/paint-*.js Shimmer/Web/
for S in rain storm surf crickets forest purr; do test -s "Shimmer/Web/$S.mp3" || { echo "no $S.mp3"; exit 1; }; done
du -sh Shimmer/Web
