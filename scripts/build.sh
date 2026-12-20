#!/usr/bin/env bash
# Minifizierte Fassung nach dist/ (terser für JS, csso für CSS)
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/ordo
for f in ordo/*.js; do
  name=$(basename "$f")
  if [ "$name" = "qr.js" ]; then cp "$f" "dist/ordo/$name"; continue; fi
  npx terser "$f" -c -m --keep-fnames -o "dist/ordo/$name"
done
for f in ordo/*.css; do npx csso "$f" -o "dist/ordo/$(basename "$f")"; done
cp index.html dist/index.html
# Jede Datei muss unter 64 KB bleiben (Grenze beim Hochladen in die Testversion)
fail=0
for f in dist/ordo/*; do
  s=$(wc -c < "$f"); if [ "$s" -ge 65536 ]; then echo "ZU GROSS: $f ($s Bytes)"; fail=1; fi
done
ls -l dist/ordo
exit $fail
