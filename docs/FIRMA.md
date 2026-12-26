# Unyo als Firma

## Mitarbeiter (`.claude/agents/`)
produkt (Oberfläche), ki, anruf, sicherheit, website, pruefer (unabhängige Abnahme). Der Leiter teilt zu, führt zusammen und veröffentlicht. Sparsam: höchstens ein Mitarbeiter gleichzeitig, nur wenn die Aufgabe groß ist; gezielte Tests statt aller.

## Engpässe, wichtigster zuerst
1. **TURN fehlt.** In manchen Mobilfunk- und Firmennetzen verbindet sich ein Anruf nur mit Umleitung. Der Actor ist vorbereitet: Geheimnisse `TURN_KEY_ID` und `TURN_KEY_TOKEN` (Cloudflare Realtime) in Base44 setzen.
2. **Browser-KI noch nie mit echtem Modell gelaufen** (Netz der Bauumgebung sperrt den Download). Braucht einen Versuch auf einem echten Rechner.
3. **Impressum**: Angaben liegen in `website/rechtliches.json` (absichtlich nicht im öffentlichen Repo). Der Datenschutztext ist nicht anwaltlich geprüft.
4. **Newsletter-Versand** braucht einen Dienst und eine eigene Domain.
5. **Konten und Abgleich** brauchen den eigenen Server (Miete, Domain).
6. **Echte Geräte**: iPhone, Android, Safari, Firefox ungetestet.

7. **Programm unterschreiben** (Windows-Zertifikat, Apple-Konto): ohne warnen beide Systeme beim ersten Start. Kostet jährlich.
8. **Echte Mailkonten** (Gmail, iCloud, GMX) sind noch nicht getestet, nur eigene Prüf-Server.

Was danach kommt, steht in `docs/PLAN.md` (zuerst: Unyo Meet).

## Name
Seit 23.12.2026 heißt das Produkt **Unyo** (vorher ORDO). Unverändert bleiben müssen: appId `app.ordo.programm`, Adresse `ordo://app`, Datenordner „ORDO“, Schlüsselnamen (`ordo-…`), Datenbank `ordo`, die Fläche „ORDO Anruf“. Sonst gehen bestehende Daten verloren. Noch offen: Markenprüfung (EUIPO, DPMA), Domain, Repo- und Base44-Adresse.

## Website
Text plus acht fertige Filme, die beim Hinscrollen einmal ablaufen. Quelle der Filme ist die frühere 3D-Fassung `website/werkstatt.html` (geht nicht online): `npx vite build && node scripts/filme.mjs [name]`, etwa 3 Minuten je Film.

## Bekannt und offen
- Am Tisch: Weitergesagte Knoten sind nur gekennzeichnet („Cem (laut Ben)“). Beweisbar wären sie erst mit einer Unterschrift je Knoten.
- Ein bösartiger Unyo-Server kann bei Team-Flächen eine falsche Rolle „Besitzer“ behaupten; vor der Freigabe von Konten prüfen (Skript-Befund „rolle-besitzer“).
- Der eigene Server hält WebSocket-Verbindungen zu unbekannten Pfaden offen.

## Nacht 24.12.2026
Engpässe 1–8 brauchen Zugangsdaten oder echte Geräte, deshalb Fehlersuche als Nutzer. Behoben: Was über „Suchen oder eintragen“ angelegt wird (Notiz, Liste), lag bei leerer oder verschobener Fläche unter dem Schriftzug und der Zeile, auf dem Handy teils außerhalb. Jetzt landet es frei im sichtbaren Bereich zwischen Zeile und Faden. Außerdem kein schwarzer Rahmen mehr um die Fläche nach dem Entsperren oder nach Escape in der Zeile (mit Tab bleibt der Fokusrahmen). Prüfung: `tests/ai-platz.test.ts`, Handy-Schritt in `e2e-web.mjs`. Beobachtet: Teil 2 von `test:web` lief einmal in vier Läufen in eine Zeitüberschreitung („Diesen und alle danach“), sonst grün.

## Nacht 25.12.2026
Engpässe 1–8 brauchen weiter Zugangsdaten oder echte Geräte, deshalb Fehlersuche in der Zeile ohne Modell. Behoben: „Bericht bis Freitag“, „Steuererklärung bis 31.5.“ wurden als Suche gelesen und legten nichts an; jetzt eine Aufgabe mit Fälligkeit. „Präsentation fertig machen bis morgen“ wurde als Abhaken gelesen (hätte eine vorhandene Aufgabe erledigt); jetzt eine neue Aufgabe. Vier neue Prüfsätze in `tests/ai-saetze.ts`. Grenze: „Urlaub bis Freitag“ wird ebenfalls eine Aufgabe.

## Nacht 26.12.2026
Engpässe 1–8 brauchen weiter Zugangsdaten oder echte Geräte, deshalb Fehlersuche im Kalender. Behoben: Im Monat stand bei vollen Tagen „1 weitere“ als toter Text; ein Klick darauf legte einen neuen Termin an. Jetzt zeigt jedes Feld so viele Termine, wie hineinpassen (passt sich beim Ändern der Fenstergröße an), und „n weitere“ öffnet den Tag. Außerdem ließ sich bei einer Serie „Bis“ vor den ersten Tag legen; die Serie verschwand dann ganz. Jetzt beginnt „Bis“ frühestens am Starttag. Prüfung: Teil 6 in `e2e-web.mjs`. Handy (390 px) unverändert: dort zeigt der Monat weiter Striche.

## Nach jeder Sitzung
Immer sagen: was neu ist und wo man es ansehen kann (Link und genauer Weg).

## Abnahme vom 23.12.2026
Ein unabhängiger Durchgang fand 24 Punkte. Alle schweren und mittleren sind behoben und nachgeprüft. Offen: einheitliche Wörter (Post, Mail, Brief; Treffen, Kennengelernt). Nie geprüft: echte Mail-Anbieter, echtes Sprachmodell, echte Handys, Safari und Firefox, das Programm unter Windows und Mac.
