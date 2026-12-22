#!/usr/bin/env bash
# Startet bei Bedarf einen lokalen Server und führt alle Pflicht-Tests aus.
# Aufruf: scripts/test.sh [port]   (Standard 8771)
set -uo pipefail
cd "$(dirname "$0")/.."
PORT="${1:-8771}"
SRV=""
if ! curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then
  python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
  SRV=$!
  for i in $(seq 1 20); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 0.3; done
fi
total=0
for t in test-full test-new test-mobile test-ai test-v2 test-hub test-team test-notes test-serien test-rhythmus test-ki; do
  echo "== $t"
  out=$(node "tests/$t.js" "$PORT" 2>&1)
  echo "$out" | grep -E '^FAIL |ERRS|FAILS [0-9]+' || true
  # Ein Test kann mehrere FAILS-Zeilen melden (z. B. Desktop und Handy): alle addieren
  n=$(echo "$out" | grep -oE 'FAILS [0-9]+' | awk '{s+=$2} END {if (NR) print s}')
  if [ -z "$n" ]; then echo "$t: kein FAILS-Ergebnis (abgebrochen?)"; echo "$out" | tail -5; n=1; fi
  total=$((total + n))
done
[ -n "$SRV" ] && kill "$SRV"
echo "GESAMT FAILS $total"
[ "$total" -eq 0 ]
