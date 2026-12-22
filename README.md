# ORDO · Testversion

Eine minimalistische All-in-one-Arbeitsplattform als unendliches Whiteboard: Widgets, Mindmaps, Bereiche, Kontakte,
Calls, Meldungen, Firmenarchiv, Messe-Modus und eine eingebaute Befehls-KI, die nur auf dem eigenen Gerät arbeitet.

**Oberstes Gebot:** Nichts verlässt den Account ohne Vorschau und Bestätigung in der „Schleuse“.

Live-Testversion (Base44): https://ordo-testversion-b7a3f12b.base44.app

## Starten

Kein Build nötig, alles sind einfache Skripte im Browser.

```bash
npm start            # http://127.0.0.1:8771
```

Daten liegen in dieser Testversion nur im Browser (localStorage). Es gibt keinen Server und kein Konto.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Seite und Grundgerüst |
| `ordo/core.js` | Daten, Whiteboard, Mindmap, Schleuse, Dialoge |
| `ordo/items.js` | Widgets, Hinzufügen, Punkt-Menü |
| `ordo/ai.js`, `ai2.js`, `ai3.js` | Befehls-KI (feste Befehle, natürliche Sätze, alle Handgriffe) |
| `ordo/panels.js` | Seitenleiste: Kontakte, Meldungen, Archiv, Einstellungen, Hilfe |
| `ordo/call.js` | Call |
| `ordo/flaeche.js` | „:“-Befehle, Markieren, Startscreen, Geräte-Screens, Splitscreen, Fenstergrößen, Mindmap-Listen, Rückgängig/Wiederholen |
| `ordo/apps.js` | Widgets zu allem, Widget-Einstellungen, Kalender, Mail und Aufgaben in voller Größe |
| `ordo/extras.js` | Dateien, Texterkennung, Sprache, Messe-Modus, Start |
| `ordo/more.js` | Präsentieren, Aufgaben aus Calls, Nachfassen nach der Messe |
| `ordo/tutorial.js` | Interaktive Kurzeinführung und große Einrichtung mit der KI |
| `ordo/hub.js`, `hub2.js` | Verbindungen aller Konten; Mail, Kalender, Kontakte, Telefon, Nachrichten und Dateien über alle Konten mit Herkunfts-Kennzeichen und Filtern |
| `ordo/auth.js` | Test-Login, Daten je Konto |
| `ordo/team.js`, `meet.html` | Ausschnitt im Call teilen, Teamflächen, Gast-Seite „ORDO Meet“ |
| `ordo/notes.js` | Notizen-App, Notizen an Zweigen |
| `ordo/serien.js` | Terminserien: Rhythmen (täglich, alle n Wochen, mehrere Wochentage, werktags, monatlich, vierteljährlich), einzelne Termine ändern oder ausfallen lassen, ab einem Tag ändern, Serie beenden; Termin-Fenster |
| `ordo/ui.js` | Leichter verschieben, Fenster an allen Kanten aufziehen |
| `ordo/qr.js` | qrcode-generator 1.4.4 (MIT) |
| `ordo/app.css`, `app2.css`, `hub.css` | Gestaltung |

Reihenfolge der Skripte: core, items, ai, ai2, panels, call, flaeche, apps, ai3, extras, more, tutorial, hub, hub2, team, notes, serien, ui (auth direkt nach core).

## Bauen und testen

```bash
npm install
npx playwright install chromium   # einmalig, falls noch kein Browser da ist
npm run build                     # minifizierte Fassung nach dist/
npm start                         # in einem Terminal
npm test                          # im zweiten Terminal; alle Tests müssen „FAILS 0“ melden
```

`node tests/test-audit2.js <port> tests/test-saetze.txt` gibt die Antworten der KI auf über 200 Beispielsätze aus.

## Für die richtige App

`docs/UEBERTRAGUNG.md` beschreibt jede Funktion technikunabhängig (Verhalten, Auslöser, Datenfelder, was simuliert ist),
damit sie sich in die richtige ORDO-App übertragen lässt. `docs/NOTIZEN.md` enthält Arbeitsnotizen zum Aufbau.

## Was simuliert ist

Senden, Teilen, Anrufen, alle Verbindungen (Mail, Kalender, Kontakte, Telefon, Messenger, Cloud-Speicher, LinkedIn), Calls mit anderen Menschen und Delegieren sind nachgestellt.
Die Abläufe und die Schleuse davor sind echt. Die KI arbeitet mit festen Regeln, nicht mit einem Sprachmodell.
