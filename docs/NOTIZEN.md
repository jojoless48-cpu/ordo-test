ORDO Testversion · Arbeitsnotizen für spätere Läufe
Stand: 21.12.2026 (nächtlicher Lauf: Terminserien)

DATEIEN (Reihenfolge in index.html, alles klassische Skripte im globalen Bereich)
  core.js    Kern: Daten, Whiteboard, Mindmap, Schleuse, Dialoge (Quelle in core.1 + core.2)
  items.js   Widgets, Hinzufügen-Menü, Punkt-Menü
  ai.js      Lokale Befehls-KI: feste Befehle, Rechnen, Vorschlagsliste
  ai2.js     KI-Erweiterung (neu): aiPre() läuft VOR den festen Befehlen, aiLate() kurz vor
             „nicht verstanden“. Rückfragen (askChoice, chooseRef), Tagesplan, Vorschläge,
             Call-Vorbereitung, Zusammenfassungen, Mindmaps aus Inhalten, Termine ändern,
             Aufgaben abhaken, Kontakte aus einem Satz, Export nur über die Schleuse.
  panels.js  Seitenleiste: Kontakte, Meldungen, Archiv, Einstellungen, Hilfe …
  call.js    Call (alles hinter dem Punkt)
  extras.js  Dateien, Texterkennung, Sprache, Messe-Modus, Einführung, Start
  flaeche.js (neu) „:“-Befehle, Markieren, Startscreen, Geräte-Screens, Splitscreen, Fenstergrößen,
             Mindmap-Listen (überschreibt radialLayout/fitRadial/keepVisible aus core.js)
  apps.js    (neu) Widgets zu allem, Widget-Einstellungen, Apps in voller Größe (Kalender, Mail, Aufgaben)
             (umhüllt itemHTML und openItemMenu)
  ai3.js     (neu) KI-Abdeckung aller Handgriffe (umhüllt aiPre)
  more.js    (neu) Präsentieren von Bereichen, Aufgaben aus Calls, Nachfassen nach der Messe
  tutorial.js(neu) interaktive Kurzeinführung (ersetzt startTour/showTour/endTour) und große Einrichtung
  hub.js     (neu) Verbindungen (S.accounts), Herkunfts-Kennzeichen, Mail/Kalender/Kontakte über alle Konten
  hub2.js    (neu) Telefon, Nachrichten, Dateien über alle Konten
  auth.js    (neu, direkt nach core.js) Test-Login, Daten je Konto (setzt KEY vor boot)
  team.js    (neu) Ausschnitt im Call teilen, Teamflächen, Echtzeit per BroadcastChannel; meet.html + meet.js + meet.css = Gast-Seite
  notes.js   (neu) Notizen an Zweigen nur bei offenem Zweig sichtbar, Notizen-App/-Widget
  serien.js  (neu) Terminserien: Ausfalltage (ex), Ende (until), herausgelöste Termine (sid/sday); umhüllt eventsOn, evBtn, aiPre
             und ersetzt eventDialog aus apps.js/hub.js. Regeln (series…) sind frei von Oberfläche.
  ui.js      (neu) Greifen an Knöpfen, Fenster an allen Kanten aufziehen
  Reihenfolge in index.html: core, items, ai, ai2, panels, call, flaeche, apps, ai3, extras, more, tutorial, hub, hub2, team, notes, serien, ui (auth direkt nach core).
  CSS zusätzlich hub.css.
  Wichtig: S existiert erst nach boot() in extras.js. Neue Dateien greifen auf S nur in Funktionen zu
  (UI(), DEV(), SU()) oder nach DOMContentLoaded.
  CSS: app.css (Grundlage) + app2.css (neu). Beim Bauen mit csso minifizieren (npm i csso-cli).
  qr.js      qrcode-generator 1.4.4, wird bei Bedarf nachgeladen

BAUEN
  npm i terser qrcode-generator@1.4.4
  je Datei: npx terser datei.js -c -m --keep-fnames -o dist/ordo/datei.js
  qr.js aus node_modules/qrcode-generator/qrcode.js; app.css und index.html kopieren
  Jede Datei unter 64 KB (core.js min. ca. 62 KB: Neues lieber in ai2.js/more.js oder neue Datei).

TESTEN (Playwright, Port als 1. Argument)
  test-full.js, test-new.js, test-mobile.js, test-ai.js, test-v2.js, test-hub.js, test-team.js, test-notes.js, test-serien.js müssen 0 FAILS haben.
  Achtung: test-ai.js „Nächster Schritt“ hängt von der Uhrzeit ab (schlägt z. B. zwischen ca. 14:30 und 15:00 fehl, weil dann „15:00 Gespräch Produktdesign“ zuerst kommt). Kein Fehler im Code.
  test-audit.js gibt nur Antworten aus (Sichtprüfung). Dialoge in Tests über den Hintergrund
  schließen (p.mouse.click(4,450)), nicht über den ersten Knopf: in Rückfragen steht die
  erste Option vorn, „Abbrechen“ hinten.
  Pfade in den Tests sind relativ zu tests/: D=tests/shots/v3/ (foto.jpg, notiz.txt eine Ebene
  höher in tests/shots/, kontakte.vcf in tests/shots/ und tests/shots/v3/). Bildschirmfotos der
  Tests landen ebenfalls in tests/shots/v3/ und gehören nicht ins Repository.
  Im GitHub-Repository: npm test startet den Server selbst und prüft alle neun Tests.
  test-serien.js stellt die Uhr fest (p.clock.install, Mittwoch 6.1.2027, 7 Uhr): Vorbild für alle Tests, die vom Datum abhängen.
  Neue Befehlswörter am Satzanfang in VOCAB (ai.js) aufnehmen, sonst macht fixTypos z. B. aus „beende“ „blende“.

HOCHLADEN
  write_file public/index.html, public/ordo/*.js, public/ordo/app.css (sha256:<hash>:<pfad>,
  Datei muss im Arbeitsordner liegen), danach create_checkpoint. Quellcode nach ordo-src/.

ÜBERTRAGBARKEIT (Wunsch des Nutzers, gilt für jeden Lauf)
  Jede Verbesserung muss sich später in die richtige ORDO-App übertragen lassen.
  Darum nach jedem Lauf ordo-src/UEBERTRAGUNG.md ergänzen (neuer Abschnitt oben unter dem
  Datenmodell): Verhalten, Auslöser/Beispielsätze, Regeln, Datenfelder, Fundstelle im Code,
  was simuliert ist. Neue Logik in eigenen, klar benannten Funktionen/Dateien halten, keine
  Abkürzungen, die nur in der Testversion funktionieren.

REGELN (vom Nutzer)
  Nichts verlässt den Account ohne Vorschau und Bestätigung in der Schleuse.
  Extrem minimalistisch, keine KI-Optik, nichts überlappt, Linien nie über Schrift,
  Mindmap oben links beginnend im Uhrzeigersinn, kein Punkt vor Überschriften.

OFFENE IDEEN
  - Verbindungen echt anbinden (OAuth je Anbieter über Backend), Synchronisation, Kontakt-Dubletten aus mehreren Quellen zusammenführen
  - Weitere Dienste: Notion, Trello/Asana (Aufgaben), Zoom-Kalender, Instagram/Facebook-Nachrichten, Banking nur lesend
  - Serien: alle zwei Wochen, monatlich, mehrere Wochentage; Dauer von Terminen (heute überall 1 Stunde angenommen)
  - Serien: Teilnehmer über Verschiebung oder Ausfall informieren (Entwurf, dann Schleuse)
  - Präsentieren: Reihenfolge der Bereiche selbst festlegen, Notizen pro Bereich
  - Kontakte: Dubletten-Vorschlag beim Anlegen per Satz mit Ähnlichkeitssuche
  - Tagesplan: Pausen und Fahrzeiten berücksichtigen, Plan in Kalender-Widget übernehmen
  - Echte Speicherung im Base44-Backend (heute nur localStorage im Browser)
