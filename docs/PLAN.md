# Plan nach der Grundversion

Regel: Nichts geht verloren. Der volle Stand vor dem Kürzen liegt im Zweig `voll-2026-12-22`, die alten Beschreibungen in `docs/archiv/`. Neue Ideen kommen unten auf die Merkliste.

## 0. Beta (seit 23.12.2026)
- Die Website bietet keinen Download mehr an, nur die Bewerbung für die Beta. Wer angenommen wird, bekommt ORDO nach dem offiziellen Start 6 Monate gratis.
- Bewerbungen liegen in Base44 in `BetaBewerbung`, nur für Verwalter lesbar. Zusagen schickt niemand von selbst: erst mit Freigabe.
- Entschieden am 23.12.2026: Wer die 6 Gratismonate beginnt, gibt dabei Zahlungsdaten an; danach startet das Abo von selbst. Dafür nötig: Bezahldienst (Kartendaten nie bei uns), Preis und Startdatum gut sichtbar vor dem Knopf „zahlungspflichtig bestellen“, Bestätigung per Mail, Kündigungsknopf, Erinnerung vor der ersten Abbuchung. Im Beta-Formular werden keine Zahlungsdaten abgefragt.
- Merken: Zusagen einlösen können, wenn es Bezahlung gibt. Bewerbungen ohne Zusage zum Start löschen.
- Newsletter (monatlich, damals mit 3 Gratismonaten) ruht. Die alte Seite dafür liegt in der Geschichte von `website/`, zuletzt in `77fe79b`, ebenso die Download-Seite `laden.html`.

## 1. ORDO Meet perfekt machen (zuerst, sobald die App online ist und gut läuft)
**Was bleibt:** der Tisch und das Teilen des Bildschirms in der Mitte. Das ist der Kern.

**Frage:** Was, wenn 100 Leute da sind? Alle müssen sichtbar sein und an den Tisch passen.
- *Sitzen und Stehen:* 6 bis 8 Plätze direkt am Tisch, nah und groß. Alle anderen in Rängen rundherum, wie in einem runden Saal, kleiner, aber jeder mit Bild und Namen.
- *Aufrücken:* Wer sprechen will, meldet sich und setzt sich an den Tisch. Wer fertig ist, geht zurück. Der rote Faden zeigt, wer dran ist.
- *Mitte:* Bildschirm, Notizen und Listen liegen auf dem Tisch und bleiben von jedem Platz lesbar; Näherkommen mit einer Bewegung.
- *Gruppen:* Ränge lassen sich zu Nebentischen zusammenschieben und wieder holen.

**Technik:** Bis 6 geht es direkt von Gerät zu Gerät. Darüber braucht es einen Verteiler (SFU) auf eigenem Server, dazu Verschlüsselung der Bilder und Töne im Gerät (Encoded Transform), damit der Verteiler nichts sieht. Bilder in den Rängen klein und langsam, am Tisch groß.

**Schritte:**
1. Mit 2 bis 6 echten Leuten in verschiedenen Netzen testen, Fehler sammeln. TURN einrichten.
2. Saal-Ansicht mit 100 künstlichen Gästen zeichnen und auf schwachen Rechnern messen.
3. Verteiler auf dem Server, Verschlüsselung prüfen, mit 10, 30, 100 Verbindungen messen.
4. Aufrücken, Nebentische, Gastgeber-Rechte. Bekannten Fehler beheben: Knoten unter fremdem Namen.

## 2. KI anlernen, Beruf für Beruf
Ziel: alle Arbeiten am Rechner. Reihenfolge: Büro und Vertrieb, dann Buchhaltung, Steuern und Berichte für Selbstständige, dann Programmieren, danach der Rest.
- Rechnen tut immer ORDO selbst, nie das Modell. Buchhaltung braucht dafür eigene Bausteine: Belege, Konten, Umsatzsteuer, Ausgabenliste, Export für Steuerprogramme.
- Bei Steuern und Recht steht immer dabei: ORDO ist kein Steuerberater, ein Fachmensch prüft.
- Werkzeug: Übungsgespräche mit den echten Werkzeugen erzeugen, Modell nachtrainieren (braucht eine Grafikkarte), gegen feste Prüfaufgaben messen. Nur besser gemessene Modelle kommen in die App.
- Anpassung an den Menschen: Antworten aus der Einrichtung (Arbeit, Anrede, Länge) sind drin. Weitere Fragen unauffällig dort, wo man eine Funktion zum ersten Mal benutzt.

## 3. Eigener Server
Kleiner Server in Deutschland (Vorschlag: Hetzner CX33) plus Domain. Vertrag über den Vater. Für: Konten, Abgleich, Meet-Verteiler, Newsletter. Vorher: Aufbau aus `app/docker-compose.yml` einmal echt testen, Sicherheitsprüfung wiederholen.

## Merkliste
**Herausgenommen am 22.12.2026 (liegt fertig im Zweig `voll-2026-12-22` oder ist im Archiv beschrieben):** Bereiche, Mindmaps und Zweige, Widgets, Sticker, Teamflächen und Ausschnitt-Werkzeug, Telefon mit Leitungen, Nachrichten aus Messengern, Dateien aus Speichern, Firmenarchiv, Meine Karte mit QR-Code, Messe-Modus und Nachfassen, Tagesbrief, Wochenrückblick, Spracheingabe, Verbindung zu Microsoft 365 und Google über deren Anmeldung.

**Ideen:** Haptik (Vibrieren) am Handy · Outlook und Microsoft 365 (braucht eine Anmeldung von ORDO bei Microsoft) · mehrere Karten auf einem Foto · Handschrift besser lesen (größeres Modell mit Augen) · Foto direkt vom Handy an ORDO schicken · bessere KI auf eigenem Server oder bezahlt, freiwillig über die Schleuse · unterschriebenes Programm ohne Warnung beim Start (kostet jährlich) · Update-Dateien zusätzlich mit eigenem Schlüssel unterschreiben, damit ein gekapertes GitHub-Konto nicht reicht.
