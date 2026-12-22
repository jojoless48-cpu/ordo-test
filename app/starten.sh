#!/bin/sh
# ORDO auf dem eigenen Rechner starten. Nur dieser Rechner kann es erreichen (127.0.0.1).
cd "$(dirname "$0")" || exit 1
adresse="http://127.0.0.1:8780/"
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)'; then
  echo "ORDO braucht Node.js 22 oder neuer. Lade es von https://nodejs.org und starte diese Datei noch einmal."
  [ -t 0 ] && { printf "Eingabetaste zum Schließen "; read -r _; }
  exit 1
fi
oeffnen() { if command -v open >/dev/null 2>&1; then open "$adresse"; elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$adresse" >/dev/null 2>&1; else echo "Öffne im Browser: $adresse"; fi; }
bereit() { node -e "fetch('${adresse}api/health').then(r=>r.json()).then(j=>process.exit(j.ok?0:1),()=>process.exit(1))"; }
if bereit; then echo "ORDO läuft schon."; oeffnen; exit 0; fi
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then echo "Einmalig einrichten, das dauert ein paar Minuten …"; npm ci --no-fund --no-audit || { echo "Das Einrichten hat nicht geklappt. Bist du mit dem Internet verbunden?"; exit 1; }; fi
node web/build.mjs || exit 1
(n=0; while [ $n -lt 60 ]; do if bereit; then oeffnen; exit; fi; n=$((n+1)); sleep 1; done) &
echo "ORDO startet. Dieses Fenster offen lassen; schließen beendet ORDO."
HOST=127.0.0.1 PORT=8780 exec node_modules/.bin/tsx server/src/main.ts
