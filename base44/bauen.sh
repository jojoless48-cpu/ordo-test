#!/usr/bin/env bash
# Holt ORDO aus GitHub und legt nach public/: Website auf /, ORDO Meet auf /meet, die bisherige Web-Fassung auf /app/. Aufruf: bash bauen.sh [Zweig]
# rechtliches.json (Impressum) liegt nur hier in der App, nie im öffentlichen Repo.
set -euo pipefail
Z="${1:-main}"; D=/tmp/ordo-bau; APP=6b2aeb0230df19a80ca86a07; HIER="$PWD"; test -s rechtliches.json
rm -rf $D; git clone -q --depth 1 -b "$Z" https://github.com/jojoless48-cpu/ordo-test.git $D
cd $D/app; npm ci --no-audit --no-fund >/dev/null 2>&1; node web/ki-holen.mjs; node web/build.mjs --base44=$APP
cd $D/website; cp "$HIER/rechtliches.json" .; npm ci --no-audit --no-fund >/dev/null 2>&1; VEROEFFENTLICHEN=1 npx vite build >/dev/null; test -s dist/index.html
cd "$HIER"; W=$D/app/web/public; mkdir -p public base44/actors/Tisch; find public -mindepth 1 -delete; cp -r $D/website/dist/. public/; mkdir public/app; cp -r $W/. public/app/; rm public/app/meet.html
cp $W/meet.html $W/gast-* $W/schrift-* $W/geist-* $W/zeichen.svg public/; cp $D/base44/alt-sw.js public/sw.js
cp $D/base44/actors/Tisch/entry.ts base44/actors/Tisch/entry.ts
mkdir -p base44/entities src/routes/api/public-routes; cp $D/base44/BetaBewerbung.jsonc base44/entities/; cp $D/base44/bewerbung.js src/routes/api/public-routes/beta.js
git -C $D log --oneline -1; du -sh public
