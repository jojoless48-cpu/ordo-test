# ORDO als Firma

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

Was danach kommt, steht in `docs/PLAN.md` (zuerst: ORDO Meet).

## Bekannt und offen
- Am Tisch: Weitergesagte Knoten sind nur gekennzeichnet („Cem (laut Ben)“). Beweisbar wären sie erst mit einer Unterschrift je Knoten.
- Ein bösartiger ORDO-Server kann bei Team-Flächen eine falsche Rolle „Besitzer“ behaupten; vor der Freigabe von Konten prüfen (Skript-Befund „rolle-besitzer“).
- Der eigene Server hält WebSocket-Verbindungen zu unbekannten Pfaden offen.

## Nach jeder Sitzung
Immer sagen: was neu ist und wo man es ansehen kann (Link und genauer Weg).

## Abnahme vom 23.12.2026
Ein unabhängiger Durchgang fand 24 Punkte. Alle schweren und mittleren sind behoben und nachgeprüft. Offen: einheitliche Wörter (Post, Mail, Brief; Treffen, Kennengelernt). Nie geprüft: echte Mail-Anbieter, echtes Sprachmodell, echte Handys, Safari und Firefox, das Programm unter Windows und Mac.
