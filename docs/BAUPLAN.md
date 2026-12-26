# Unyo Grundversion – Bauplan

Stand 22.12.2026. Verbindlich für alle, die mitbauen. Der volle alte Stand (Testversion mit allen Funktionen, Outlook-/Google-Anbindung) liegt unverändert im Zweig `voll-2026-12-22`, seine Beschreibung in `docs/archiv/`.

## Idee
**Unyo ist der rote Faden durch deinen Tag.** Eine ruhige Fläche, auf der alles liegt, und ein roter Faden, der zeigt, was als Nächstes kommt. Der rote Faden ist das eine Erkennungszeichen: in der App (Tagesfaden), im Anruf (Gesprächsfaden), auf der Website (3D).

## Was drin ist – und sonst nichts
1. **Fläche**: unendlich, Notizen und Listen mit Aufgaben. Verschieben, Größe, Farbe, mehrere auswählen, Rückgängig.
2. **Tagesfaden**: roter Faden am unteren Rand der Fläche; Termine und fällige Aufgaben von heute hängen daran, ein Knoten zeigt „jetzt“. Notiz auf den Faden ziehen = Termin.
3. **Kalender**: Woche und Monat, Termine mit Wiederholung. Im Monat so viele Termine je Tag, wie hineinpassen; „n weitere“ öffnet den Tag.
4. **Kontakte**: Liste, Suche, eine Karte pro Person, direkt anrufen.
5. **Eine Zeile** („Frag Unyo“): suchen, anlegen, ändern, fragen. Mit lokalem KI-Modell auf dem eigenen Rechner oder ohne Modell mit festen Sätzen.
6. **Anruf „Am Tisch“**: eigenes Anrufsystem, siehe unten.
7. **Sicherheit**: Ende-zu-Ende-Verschlüsselung, Schleuse für alles nach außen, Protokoll.

NICHT bauen, auch nicht als Knopf, Platzhalter oder „bald“: Mail, Nachrichten, Dateien, Archiv, Vorlagen, Messe-Modus, Mindmap, Sticker, Timer, Rechner, Töne, Präsentieren, Automationen, Rollen-Einrichtung, Tour mit vielen Schritten, Splitscreen, Teamflächen, Bezahlen.

## Zwei Betriebsarten, dieselbe App
- **Nur dieses Gerät**: ohne Server und Konto. Alles liegt mit einem Passwort verschlüsselt im Tresor des Browsers (IndexedDB). Anrufe gehen so nicht, das steht ehrlich da.
- **Mit Konto**: Unyo-Server (eigener Rechner oder gemietet), verschlüsselter Abgleich zwischen Geräten, Anrufe.

## Aufteilung
| Ordner | Inhalt |
|---|---|
| `app/web/src/core/` | Modell, Speicher, Verträge (`ports.ts`), Tresor, Abgleich |
| `app/web/src/` | Oberfläche |
| `app/web/src/call/` | Anruf-Oberfläche |
| `app/ai/` | KI: Werkzeuge, Prüfung, Sätze ohne Modell, lokales Modell |
| `app/client/`, `app/server/` | Verschlüsselung, Client, Server |
| `website/` | Website mit 3D und Newsletter |

## Anruf „Am Tisch“
Keine Kachelwand. Alle sitzen als runde Bilder um eine gemeinsame Tischfläche.
- **Nähe**: Wer näher rückt, ist lauter; Plätze lassen sich ziehen (Raumklang, jeder hört aus seiner Position).
- **Flüstern**: Person gedrückt halten → nur sie bekommt meinen Ton (die anderen Verbindungen erhalten technisch Stille). Alle sehen, DASS geflüstert wird.
- **Gesprächsfaden**: Eine rote Linie wächst mit dem Gespräch. Ein Druck knüpft einen Knoten: Entscheidung, Aufgabe oder Frage. Keine Aufnahme. Am Ende werden die Knoten nach Bestätigung zur Notiz und zu Aufgaben auf der Fläche.
- **Auf den Tisch legen**: Notiz, Liste oder Bildschirm in die Mitte; alle sehen sie, Notizen kann jeder beschreiben. Vorher Schleuse.
- **Melden**: Hand heben ordnet in eine sichtbare Reihe; der Faden zeigt, wer dran ist.
- **Aufstehen**: Platz bleibt frei, Mikro und Kamera wirklich aus (Gerät freigegeben).
- **Gast per Link**: ohne Konto; Schlüssel steht nur hinter dem `#` und erreicht nie den Server; Gastgeber lässt herein.
Bis 6 Personen, jeder direkt mit jedem, Ende-zu-Ende.

## Gestaltung
`app/web/src/design/tokens.css` ist die einzige Quelle für Farben, Radien, Schatten, Bewegung. Rot gehört nur dem Faden. Sonst: kühles helles Grau, Tinte, sanfte Papierfarben. Schrift Geist, lokal ausgeliefert. Extrem reduziert; nichts blinkt, nichts pulsiert von selbst, nichts überlappt. Keine KI-Optik (kein Funkeln, kein Verlauf, kein Leuchten), keine Großbuchstaben-Etiketten über Überschriften, keine Punkte vor Überschriften, keine Emojis. Bewegung nur als Antwort auf etwas; nur `transform` und `opacity`; `prefers-reduced-motion` achten. Handy (390 px) gleichwertig, Tippflächen ab 44 px. Tastatur und Screenreader funktionieren.

Texte: Deutsch, du-Form, kurz, ohne Technikwörter. Ein Fehler sagt, was los ist und was man tun kann.

## Sicherheit
- Kein Klartext und kein Schlüssel zum Server, in Logs oder in Fehlermeldungen. Kein fremdes Skript, keine fremde Schrift, kein CDN, keine Nutzungsdaten.
- Strenge CSP, kein Inline-Skript. Nutzertext nie als HTML (`textContent`).
- Nach außen nur über `Gate`. Die KI bekommt nur, was der Satz braucht, und spricht nur mit einem Modell auf diesem Rechner (127.0.0.1 / localhost / [::1]).
- Nichts wird still überschrieben oder gelöscht.

## Fertig heißt
Gebaut, Tests grün, im Browser am Desktop und Handy angesehen, ehrlich beschrieben, was fehlt. TypeScript streng (`npx tsc --noEmit`).
