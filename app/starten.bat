@echo off
rem ORDO auf dem eigenen Rechner starten. Nur dieser Rechner kann es erreichen (127.0.0.1).
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || goto keinnode
node -e "process.exit(+process.versions.node.split('.')[0]>=22?0:1)" || goto keinnode
node -e "fetch('http://127.0.0.1:8780/api/health').then(r=>r.json()).then(j=>process.exit(j.ok?0:1),()=>process.exit(1))" && goto laeuft
if exist node_modules goto bauen
echo Einmalig einrichten, das dauert ein paar Minuten ...
call npm ci --no-fund --no-audit || goto fehler
:bauen
node web\build.mjs || goto fehler
set HOST=127.0.0.1
set PORT=8780
start "" /b node web\oeffnen.mjs
echo ORDO startet. Dieses Fenster offen lassen; schliessen beendet ORDO.
call node_modules\.bin\tsx.cmd server\src\main.ts
pause
exit /b
:laeuft
start http://127.0.0.1:8780/
exit /b
:keinnode
echo ORDO braucht Node.js 22 oder neuer. Lade es von https://nodejs.org und starte diese Datei noch einmal.
pause
exit /b 1
:fehler
echo Das hat nicht geklappt. Bist du mit dem Internet verbunden?
pause
exit /b 1
