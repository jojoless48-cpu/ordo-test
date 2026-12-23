# Anruf „Am Tisch“

Stand 23.12.2026. Code: `app/client/src/call*.ts` (Technik), `app/web/src/call/` (Oberfläche), `app/server/src/rooms.ts` (Relais).

**Auf Base44** vermittelt der Actor `base44/actors/Tisch` (gleiches Protokoll, je Tisch einer). Dort darf jeder einen Tisch öffnen, ohne Konto. ORDO Meet: `/meet`. STUN: Cloudflare und Nextcloud (sehen die IP-Adresse); TURN, sobald Zugangsdaten hinterlegt sind.

## Ablauf
1. **Tisch öffnen.** Das Gerät würfelt einen Raumschlüssel (32 Byte) und ein Schlüsselpaar für dieses Gespräch. Der Server erfährt nur, was daraus abgeleitet ist: Raum-ID und Beitritts-Nachweis. Öffnen geht nur mit Konto.
2. **Kontakt anrufen.** Klingeln läuft über `OrdoClient.sendSignal` in einer eigenen Fläche „ORDO Anruf“ pro Paar. Beim allerersten Mal gibt der Anrufende die Schleuse frei und der Angerufene erlaubt es einmal. Das Klingeln enthält Raumschlüssel und einen Einmal-Ausweis; damit wird die Person ohne Nachfrage hereingelassen. Es wird alle 6 s wiederholt, höchstens 45 s.
3. **Gast per Link.** `…/meet#<64 Zeichen>`: Raumschlüssel (32 Byte) und Kennung des Gastgebers (16 Byte). Der Teil hinter `#` verlässt den Browser nicht und verschwindet sofort aus der Adresszeile. Der Gast nennt seinen Namen, klopft an und wartet.
4. **Einlass.** Der Gastgeber verschickt eine neue Gästeliste. Nur zu Personen auf dieser Liste baut ein Gerät eine Verbindung auf. Zu Wartenden gibt es keine Leitung, also weder Ton noch Bild noch Tischinhalte.
5. **Gespräch.** Jeder ist direkt mit jedem verbunden (bis 6 Personen). Fällt der Server aus, läuft es weiter; nur dazukommen kann dann niemand.
6. **Gehen.** Geräte werden freigegeben, Verbindungen und Tonkontext geschlossen. Knoten und gemeinsam geschriebene Zettel werden erst nach Bestätigung in einem einzigen `store.change` übernommen.

## Schlüssel
- `HKDF(Raumschlüssel)` → `room`, `proof`, `mix`. `mix` sieht der Server nie.
- Die Kennung einer Person ist die Prüfsumme (128 Bit) ihres öffentlichen Schlüssels.
- Signale zwischen zwei Personen: AES-256-GCM, Schlüssel aus ECDH P-256 und `mix`. Gebunden an Raum, Absender und Empfänger (AAD), mit Zeit (±90 s, Server-Uhr) und Einmalnummer. Auch wer den Link hat, kann fremde Signale weder lesen noch fälschen.
- Nur die Gästeliste der Person zählt, deren Kennung im Link steht.
- Sicherheitscode: acht Ziffern pro Paar aus beiden DTLS-Fingerabdrücken. Beide legen sich vorher fest und zeigen erst danach ihre Zufallszahl. Bytes ab 250 werden verworfen (keine Modulo-Schieflage).

## Nachrichten
| Weg | Nachricht | Zweck |
|---|---|---|
| Gerät → Server | `open`, `join`, `leave`, `admit`, `remove`, `ice`, `ping`, `msg` | Raum und Weiterleitung |
| Server → Gerät | `ok`, `here`, `ice`, `msg`, `pong`, `err` | wer erreichbar ist (nur Kennungen) |
| versiegelt | `klopf`, `liste` | Anklopfen mit Namen, Gästeliste |
| versiegelt | `hi`, `nonce`, `sdp`, `ice` | Verbindungsaufbau und Festlegung für den Code |
| Datenkanal | `st` | Tischstand: Plätze, Zustand, Zettel, Knoten |
| Datenkanal | `fl`, `bye` | „ich flüstere dir zu“, Verabschiedung |

Tischstand: pro Feld gewinnt die letzte Änderung (Lamport-Zähler, dann Kennung). Platz und Zustand darf nur die Person selbst ändern. Alles von außen wird geprüft, gekürzt und nur als Text angezeigt.

**Wer hat den Knoten geknüpft?** Absender ist, von wem die Nachricht über die gesicherte Verbindung kam, nicht was in ihr steht. Der Name kommt aus der Gästeliste. Nennt eine Nachricht jemand anderen als Urheber (nötig, damit Neue am Tisch auch alte Knoten bekommen), steht „Cem (laut Ben)“ da, bis Cem den Knoten selbst schickt. Der Urheber lässt sich später nicht umschreiben; ändert jemand anderes den Text, steht auch das dabei. Ohne Unterschrift je Knoten lässt sich ein weitergesagter Name nicht beweisen, nur kenntlich machen. Das Protokoll ist unverändert.

## Was der Server sieht
Raum-ID, Beitritts-Nachweis, öffentliche Gesprächsschlüssel, IP-Adressen, Zeitpunkte und Größe der Signale, welches Konto den Tisch geöffnet hat, beim Klingeln welche zwei Konten es betrifft. **Nicht:** Raumschlüssel, Namen am Tisch, Verbindungsbeschreibungen, Ton, Bild, Zettel, Knoten. `rooms.ts` speichert nichts und protokolliert nichts Eigenes.

TURN reicht bei schwierigen Netzen verschlüsselte Pakete weiter. Zugänge sind kurzlebig, an eine Zufallszahl gebunden und kommen erst nach dem Einlass.

## Flüstern
Jede Verbindung bekommt eine eigene Kopie der Mikrofonspur. Beim Flüstern werden die Kopien für alle anderen abgeschaltet; dort kommt Stille an. Wird das Flüstern unterbrochen (Fenster verlassen, Person weg), geht das Mikro aus, statt plötzlich laut zu werden.

Dass geflüstert wird, melden die Geräte selbst. Ein verändertes Programm könnte es verschweigen. Mit wem, erfährt nur die gemeinte Person.

## Tisch und Sitzordnung
`anordnung.ts` rechnet ohne Bildschirm aus, wer wo sitzt. Grundlage ist die **Bahn**, eine geschlossene Linie knapp innerhalb der Tischkante: Auf ihr liegt der Faden, außen sitzen die Menschen, innen liegt, was gezeigt wird. So kreuzt der Faden weder Gesichter noch Zettel noch den Bildschirm.
- **Ein Faden.** Er kommt von der Spule und legt sich als Schlinge um die Person, die spricht; schweigen alle, um die, die dran ist; beim Flüstern um beide. Wer dazwischenredet, bekommt einen Rand in Tinte. Ein Druck auf die Spule zeigt alle Knoten.
- **Bildschirm.** Er wird so groß wie möglich, die Gesichter rücken an die Seiten, die am wenigsten kosten (am Laptop links und rechts, am Handy oben und unten). Zettel liegen dann als Streifen darunter. Antippen: groß, „Näher ran“, „Vollbild“.
- **Unter dem Namen** steht genau eine Sache: was stört, sonst der Platz in der Reihe, sonst „stumm“. Nichts liegt über dem Gesicht.
- **Meldungen** haben eine eigene Zeile und schieben den Tisch zur Seite.
- **Vor der Tür.** Wartende sehen eine Tür statt eines Tisches, den sie noch nicht sehen dürfen.
- **Viele Leute.** Anordnung und Darstellung tragen bis 100: 8 am Tisch (kleine Bildschirme 6), alle anderen in Ringen darum; wer spricht, rückt auf, wer am längsten still war, geht zurück. Das ist nur vorbereitet und mit erfundenen Leuten geprüft. Verbindungen gibt es für höchstens 6, mehr verspricht die Oberfläche nirgends. Bei 100 auf dem Handy sind die Bilder 27 bis 29 Pixel groß und Namen abgeschnitten; Tippen zeigt den ganzen Namen.

## Nähe und Echo
Lautstärke und Seite kommen aus dem Abstand am Tisch (WebAudio: Gain und StereoPanner), nie unter 0,4; wer spricht, mindestens 0,6. `<audio>.volume` kennt keine Seite und ist auf iPhones wirkungslos. HRTF verändert das Signal stärker und wurde deshalb nicht genommen. Läuft WebAudio nicht, spielt das einfache Element weiter.

## Zuverlässigkeit
Drei Medienspuren werden einmal angelegt und danach nur getauscht (`replaceTrack`). Ein Wächter prüft alle 2 s: verlorene Signale wiederholen, ICE-Neustart, danach Neuaufbau mit wachsender Geduld. Kommt ein Gerät nicht mit, werden Bildgröße und Bildrate gesenkt, der Ton nicht.

Für „neu geladen“ liegen Raumschlüssel, eigener Gesprächsschlüssel und Gästeliste im `sessionStorage` des Fensters, bis man geht. Das ist Klartext auf dem eigenen Gerät.

## Grenzen
- 6 Personen, 8 Wartende, 12 Stunden je Tisch, 4 offene Tische je Konto, 64 KB je Signal.
- 24 Zettel zu 4000 Zeichen, 60 Punkte je Liste, 100 Knoten.
- Schreiben zwei im selben Moment auf denselben Zettel, gewinnt die letzte Änderung des ganzen Texts. Solange jemand schreibt, ist der Zettel für andere gesperrt.
- Ist der Gastgeber weg, kann niemand Neues herein. Sind alle weg oder laden gleichzeitig neu, ist der Tischstand verloren.
- Bei direkter Verbindung sehen die Personen am Tisch gegenseitig ihre IP-Adresse.
- Klopfen und Klingeln haben einen kurzen Ton. Ist ORDO geschlossen, klingelt nichts.

## Einbauen
`mountCall(root, { ...CallDeps, client })`; ohne `client` gehen nur Gast-Links. Alle Ereignisse aus `OrdoClient.connect` an `onEvent` geben, auch `hello` und `spaces`. Gast-Seite: `gast.html` nach `public/`, `gast.ts` als `gast.js` mit `gast.css` bündeln; `/gast` liefert `rooms.ts` aus.

## Tests
`npx vitest run tests/call.test.ts`, `npx tsx tests/e2e-call.mjs [zwei gast drei sechs abbruch geraete tisch angriff]`, Fotos: `npx tsx tests/e2e-call-bilder.mjs <Ordner>`. Sitzordnung: `npx vitest run tests/anordnung.test.ts`. Darstellung mit 1 bis 100 erfundenen Leuten: `npx tsx tests/e2e-saal.mjs [Ordner]`. ORDO Meet wie auf Base44: `npx tsx tests/e2e-meet.mjs`.
