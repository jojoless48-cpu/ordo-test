# ORDO · Übertragung in die richtige App

Diese Datei beschreibt jede Verbesserung aus der Testversion so, dass sie unabhängig von der Technik
(ChatGPT-Projekt, eigenes Framework, GitHub-Repo) nachgebaut werden kann: Verhalten, Auslöser,
Regeln, Datenfelder und wo es in der Testversion steht. Neue Einträge kommen oben dazu.

Grundregeln, die für jede Funktion gelten:
- Nichts verlässt den Account ohne Vorschau und Bestätigung in der Schleuse (Inhalt, nicht enthalten, sichtbar für, Ziel). Jede Entscheidung landet im Protokoll.
- Die eingebaute KI arbeitet nur mit internen Daten, ohne Internet. In der Testversion sind das feste Regeln (kein Sprachmodell); in der richtigen App kann ein lokales Modell dieselben Absichten erkennen. Die Absichten und Antworten unten sind die Vorgabe.
- Jede Änderung durch die KI ist rückgängig machbar (Knopf „Rückgängig“ in der Meldung).
- Nichts überlappt; Neues weicht automatisch aus. Linien laufen nie sichtbar über Schrift.
- Minimalistisch, keine KI-Optik, ruhige eigene Animationen, am Handy gut bedienbar.

Datenmodell der Testversion (Kurzform, alles in einem Zustand `S`):
- `items[]`: Objekte auf dem Whiteboard. `type`: sticky (Notiz: text, color, stk = Sticker), text, frame (Bereich: title, w, h, collapsed), node (Mindmap: title, kids[] = {label, go, ref, kids}), tasks (tasks[] = {t, d, due, who, doneAt, src}), today, week, calc, timer (min, left, run), contactsw, focus, image, file, link. Alle haben x, y, parent (Bereich), vis.
- `events[]`: Termine {day ISO, time HH:MM, t, who, rep 'd'|'w', wd, frame}
- `contacts[]`: {name, firm, role, branch, kind, event, date, where, email, phone, link, tags, keep (Tage), last, notes[] {d, t}, bday 'MM-TT', vip, fu}
- `reminders[]`, `inbox[]` {t, urgent, read}, `archive.folders[]` {name, files[] {n}}, `log[]` (Protokoll der Schleuse)

- `accounts[]` und `acc` an Mails, Terminen, Anrufen, Unterhaltungen, Dateien; `contacts[].src` (siehe Teil 3)

---

## Lauf 22.12.2026: Serien-Rhythmen – alle zwei Wochen, mehrere Wochentage, werktags, monatlich, vierteljährlich (serien.js)

Verhalten
- Serien können jetzt mehr als „täglich“ und „jeden Montag“: alle n Tage, alle n Wochen, mehrere Wochentage (auch werktags = Mo–Fr), monatlich an einem Tag im Monat, alle n Monate (vierteljährlich = alle 3 Monate).
- Gibt es den Monatstag nicht (31. im Februar, April …), findet der Termin am letzten Tag dieses Monats statt. Der nächste Monat nimmt wieder den eigentlichen Tag (31.).
- Bei „alle n Wochen/Monate“ zählt der Abstand ab der Woche (Montag bis Sonntag) bzw. dem Monat des ersten Termins. Beim Verschieben aller Termine auf einen anderen Wochentag bleibt dieser Takt erhalten (Termin am Dienstag alle zwei Wochen → Donnerstag derselben Wochen).
- Alles Bisherige gilt unverändert für jeden Rhythmus: einzelne Termine verschieben oder ausfallen lassen, ab einem Tag ändern, Serie beenden, zurückholen, Rückgängig.
- Termin-Fenster: „Wiederholt“ hat Nie, Täglich, Wöchentlich, Alle zwei Wochen, Monatlich, Vierteljährlich (seltenere Abstände aus Sätzen erscheinen als eigene Zeile, z. B. „Alle drei Wochen“). Bei wöchentlichen Rhythmen erscheint „An diesen Tagen“ mit sieben Tagen Mo–So zum Antippen; vorgewählt ist der Wochentag des Termins, und er wandert mit, wenn man den Tag ändert (solange nur ein Tag gewählt ist). Bei Serien erscheinen Rhythmus und Tage nur bei „Diesen und alle folgenden“ bzw. „Alle Termine der Serie“.
- Die Regelzeile im Fenster und in Meldungen nennt den Rhythmus in Worten: „Jeden Dienstag und Donnerstag, 18:00 Uhr“, „alle zwei Wochen am Dienstag, 10:00 Uhr“, „werktags, 08:30 Uhr“, „monatlich am 31., 10:00 Uhr, bis 31.01.2027“.
- Neue Serie per Satz meldet zusätzlich den ersten Termin („Zuerst Dienstag, 12.01.“).

Auslöser und Beispielsätze
- Neu anlegen: „Alle zwei Wochen Dienstag 10 Uhr Jour fixe“, „Jede zweite Woche freitags 14 Uhr Review bis 31.1.“, „Alle 14 Tage freitags …“, „zweiwöchentlich …“, „Jeden Montag und Mittwoch 9 Uhr Sport“, „montags, mittwochs und freitags 7 Uhr Laufen“, „Werktags 8:30 Standup“ (auch „wochentags“, „jeden Werktag“, „montags bis freitags“), „Monatlich am 15. 10 Uhr Abrechnung“, „Jeden 1. um 9 Uhr Miete prüfen“, „Vierteljährlich am 15. Bericht“, „Alle 3 Monate am 1. …“, „Alle zwei Tage Blumen gießen“.
- Rhythmus einer bestehenden Serie ändern: „Stelle den Sport auf alle zwei Wochen um“ (Wochentage bleiben), „Mach den Sport montags und donnerstags“, „Ändere die Abrechnung auf monatlich am 1.“.
- Nicht als Serie verstanden (absichtlich): „Montag und Mittwoch …“ ohne „jeden“ und ohne Plural, sowie Plural ohne „jeden“ und ohne Uhrzeit („montags habe ich frei“).
- „jeden Montag 9 Uhr Teamrunde“ (ein Wochentag) und „täglich um 8 …“ laufen wie bisher.

Regeln (frei von Oberfläche, für die echte App direkt übernehmbar)
- seriesHas(e, d): findet die Serie e am Tag d statt? Prüft Beginn, Ende (until), Ausfalltage (ex) und den Rhythmus:
  d: (Tage seit Beginn) mod iv = 0 · w: Wochentag in wds (sonst wd) und (Wochen zwischen den Montagen von Beginn und d) mod iv = 0 · m: (Monate seit Beginn) mod iv = 0 und d = Monatstag md (bzw. letzter Tag des Monats).
- core.js fragt Serien nur noch über repeatsOn(e, d) ab (Grundregel täglich/wöchentlich); serien.js ersetzt repeatsOn durch seriesHas. Damit lesen Kalender, Heute, Woche, Tagesplan, freie Zeiten und Erinnerungen automatisch jeden Rhythmus.
- seriesParseRhythm(text, any): erkennt den Rhythmus am Satzanfang → { rep, iv, wds, md, len }; seriesFromSentence(raw) legt daraus die Serie an (Uhrzeit und Titel aus dem Rest, „bis …“ als Ende). rhythmStart(r, from) liefert den ersten passenden Tag.
- seriesSetRhythm(e, r, day) setzt Rhythmusfelder und den Bezugstag; sameRhythm(e, r) vergleicht. seriesChange() wechselt Rhythmus bzw. verschiebt Wochentage (wds wandern mit) und Monatstag (md, Beginn per monthShift).
- seriesRhythm(e) / seriesRule(e): Text für Meldungen und Fenster. rhythmOptions(e) / rhythmFromForm(f): Auswahl im Fenster ↔ Rhythmus.
- Abstand 1–12, Monatstag 1–31; anderes wird nicht als Rhythmus erkannt.

Datenfelder (S.events[], zusätzlich zu Teil „Terminserien“)
- rep: 'd' | 'w' | 'm' (neu: 'm' = monatlich)
- iv: Abstand in Tagen/Wochen/Monaten (fehlt = 1)
- wd: ein Wochentag (0 = Sonntag), bleibt für Kompatibilität gesetzt; wds: mehrere Wochentage, z. B. [2, 4] (nur wenn mehr als einer)
- md: Tag im Monat (1–31) bei 'm'
- day: erster Tag; bei iv > 1 und bei 'm' der Bezugspunkt für den Abstand
- Alte Daten ({ rep: 'w', wd } ohne iv/wds) funktionieren unverändert.

Fundstelle im Code
- ordo/core.js: repeatsOn(), eventsOn()
- ordo/serien.js, Teil 1 (Regeln): isoWeekStart, monthsBetween, monthShift, seriesWds, monthDay, seriesHas, seriesRhythm, seriesRule, seriesSetRhythm, sameRhythm, seriesChange, seriesParseRhythm, rhythmStart
- ordo/serien.js, Teil 2 (Fenster): rhythmOptions, rhythmFromForm, eventForm („An diesen Tagen“, data-evwds), eventDialog
- ordo/serien.js, Teil 3 (KI): seriesFromSentence, Rhythmus ändern in serienAi
- ordo/app2.css: .ev-wds, .chip.ev-wd
- Tests: tests/test-rhythmus.js (feste Uhr Mittwoch 6.1.2027, 7 Uhr), Sätze in tests/test-saetze.txt

Was simuliert ist / offen
- Nichts verlässt den Account: Serien bleiben lokal, Teilnehmer werden nicht benachrichtigt (wie bisher, steht in den Meldungen).
- Nicht verbundene Kalender (Outlook/Google) bekommen den Rhythmus in der Testversion nicht. In der echten App entspricht er RRULE (RFC 5545): d → FREQ=DAILY;INTERVAL=iv · w → FREQ=WEEKLY;INTERVAL=iv;BYDAY=… · m → FREQ=MONTHLY;INTERVAL=iv;BYMONTHDAY=md (für „letzter Tag, falls es den Tag nicht gibt“ zusätzlich BYMONTHDAY=-1 mit BYSETPOS bzw. die Regel beim Abgleich anwenden) · ex → EXDATE · until → UNTIL.
- Noch nicht: „jeden ersten Montag im Monat“ (n-ter Wochentag), jährlich, Dauer von Terminen.
- Beim Umstellen auf „alle n …“ oder „monatlich“ für alle Termine beginnt der Takt beim bearbeiteten Termin; frühere Termine der Serie entfallen dadurch in der Ansicht.

---

## Lauf 21.12.2026: Echte Verbindungen – Microsoft 365 / Outlook und Google Kalender/Kontakte (app/web/src/connect.ts) – nur echte App

- „Konto verbinden“ → Outlook / Outlook Kalender / Outlook Kontakte: zuerst die Schleuse („Nur lesen: Kontakte aus deinem Microsoft-Konto“, nicht enthalten, sichtbar für Microsoft), dann eigenes Anmeldefenster direkt bei Microsoft (OAuth 2 mit PKCE, Rücksprung auf `/oauth.html`).
- Zugang (Access/Refresh-Token) liegt in `S.secrets[<Konto-ID>]` und wird wie alles andere Ende-zu-Ende verschlüsselt synchronisiert. Der ORDO-Server sieht weder Passwort noch Zugang.
- Abgleich sofort und alle 10 Minuten, solange ORDO offen ist (`window.ordoSyncNow()` für sofort). Jeder Eintrag hat `acc` (Konto) und `ext` (ID bei Microsoft): Geändertes wird aktualisiert, Neues angelegt, bei Microsoft Gelöschtes entfernt, nichts doppelt.
- Felder: Kontakte → name, firm, role, email, phone, notes, src ['c0', Konto]; Termine (−7 bis +90 Tage) → day, time, end, t, who, where; Mails (Posteingang, neueste 50) → from, addr, sub, body (Text), at, read, box 'in'.
- In der echten App legt keine Verbindung mehr Beispieldaten an. Andere Anbieter melden ehrlich „wird als Nächstes gebaut“.
- Einrichtung beim Betreiber: siehe app/README.md („Verbindungen einrichten“). Nötig ist nur die Anwendungs-ID aus Microsoft Entra.
- Google Kalender und Google Kontakte (gcal, gcon): Anmeldung direkt bei Google im Token-Verfahren (kein geheimer Schlüssel), nur lesen. Kontakte über People API (alle Seiten), Termine −7 bis +90 Tage aus dem Hauptkalender, Uhrzeiten in Europe/Berlin, ganztägige ohne Uhrzeit, abgesagte weggelassen.
  Zugang gilt etwa eine Stunde; danach einmalige Meldung „bitte kurz neu verbinden“ mit Knopf, die Daten bleiben stehen.
- Gmail: ehrliche Meldung, dass es später kommt (Google verlangt für Mail-Lesen eine kostenpflichtige Sicherheitsprüfung).
- Noch offen: iCloud (CalDAV/CardDAV), IMAP/GMX/WEB.DE, Senden (nur über die Schleuse), Abgleich während ORDO geschlossen ist.

---

## Lauf 21.12.2026: Eigenes Anrufsystem (app/client/src/call.ts, app/web/src/calls.ts) – nur echte App

Schon die echte Umsetzung; die Testversion behält ihre simulierten Anrufe (call.js), bis die echte App sie ablöst.

- Medien: WebRTC direkt Gerät ↔ Gerät, DTLS-SRTP. Der ORDO-Server ist nie im Medienweg. TURN (coturn) reicht nur verschlüsselte Pakete weiter.
- Verbindungsaufbau („Signale“: ring, accept, decline, desc, cand, bye) ist mit dem Schlüssel der gemeinsamen Fläche verschlüsselt (AES-GCM, AAD `signal:<Fläche>:<von>:<an>`, Zeitstempel ±2 min, Einmal-Nummer gegen Wiederholung).
  Der Server leitet nur zwischen zwei Mitgliedern derselben Fläche weiter (Prüfung in der Datenbank, Mengenbegrenzung pro Verbindung) und sieht keinen Inhalt.
  Weil auch die DTLS-Fingerabdrücke in den verschlüsselten Signalen stecken, kann sich der Server nicht dazwischenschalten.
- Sicherheitscode: 3 Zahlenpaare aus beiden DTLS-Fingerabdrücken, auf beiden Seiten gleich. Zum Vergleichen am Telefon.
- Sicherheitsnummer pro Person (Fingerabdruck des öffentlichen Schlüssels) in „Personen“: einmal vergleichen, dann ist klar, dass die Einladung an die richtige Person ging.
- Oberfläche (Menü oben rechts → „Personen & Anrufe …“): eigene Sicherheitsnummer, Person per E-Mail einladen (legt beim ersten Mal eine Team-Fläche „Team“ an), Liste mit „Video“ / „Anruf“.
  Eingehend: „X ruft an“ mit Annehmen / Nur Ton / Ablehnen. Im Anruf: Video groß, eigenes Bild klein, Mikro, Kamera, Auflegen, Status und Sicherheitscode. Keine Antwort nach 45 s → beendet. Läuft schon ein Anruf, wird ein zweiter automatisch abgelehnt.
- Gruppen: jeder mit jedem, sinnvoll bis etwa 6 Personen. Für größere Runden später ein Verteiler (SFU) mit zusätzlicher Ende-zu-Ende-Verschlüsselung der Medien.
- Verknüpft (echte App): „Anrufen“ bei einem Kontakt ruft per ORDO an, wenn die E-Mail des Kontakts zu einer Person im Team gehört. Sonst: Telefonnummer → das Gerät wählt selbst (`tel:`); nur E-Mail ohne ORDO-Konto → Hinweis und „Personen“ mit vorausgefüllter E-Mail.
  „Call starten“ ohne Kontakt öffnet „Personen“. Telefon-App „Anrufen …“ und Wahltasten wählen über das Gerät. Jeder Anruf steht in der Anrufliste (S.calls, Konto t0 „ORDO-Anrufe“: ausgehend, eingehend, verpasst, Dauer in Sekunden).
  Der Ausschnitt-Teilen-Ablauf der Teamfläche nutzt bis auf Weiteres den simulierten Call (`openCallSim`).
- Server: `docker compose --profile anrufe` startet coturn mit; ORDO_DOMAIN + TURN_SECRET reichen.
- Noch offen: Bildschirm/Ausschnitt im echten Anruf teilen, Gruppenanrufe in der Oberfläche (Kern kann es).

Tests: `app/tests/call.test.ts` (nur Mitglieder, verschlüsselt, Manipulation, Wiederholung, Außenstehende selbst mit gestohlenem Schlüssel, TURN-Zugang), `app/tests/e2e-call.mjs` (echte WebRTC-Verbindung mit Testkamera), `app/tests/e2e-call-ui.mjs` (Oberfläche Ende zu Ende).

---

## Lauf 21.12.2026: KI, die die App selbst anpasst (app/ai, ordo/ki-core.js, ordo/ki.js)

Diese Funktion ist **schon die echte**: Der Kern liegt in `app/ai/` (TypeScript, getestet) und wird für die Testversion
zu `ordo/ki-core.js` gebaut (`cd app && npm run build:ki`). Testversion und echte App nutzen denselben Code; übertragen heißt hier nur: nicht von Hand nachbauen.

Ablauf für jeden Satz:
1. Ein Modell schlägt Aktionen vor. Ohne Modell: eingebaute Regel-KI (`app/ai/rules.ts`) für häufige Sätze.
   Mit eigenem KI-Server: jeder Server mit OpenAI-kompatibler Schnittstelle (llama.cpp, vLLM, Ollama) über `OpenAICompatibleEngine`;
   Adresse und Modell in „KI & Automationen“, nur `https://` (oder localhost). Kein Anbieter ist fest eingebaut.
2. Jede vorgeschlagene Aktion wird gegen ihr Schema geprüft (`app/ai/schema.ts`, eigene kleine Prüfung). Unbekannte Aktionen und ungültige Angaben werden nie ausgeführt; fremde Felder werden verworfen.
3. Grundsatz-Prüfung (`app/ai/principles.ts`), unabhängig vom Modell:
   - **ok** → ausführen, Meldung mit „Rückgängig“.
   - **Hinweis** (leichter Verstoß) → Dialog „Kurzer Hinweis“ mit Begründung, nur nach „Trotzdem ausführen“. Beispiele: Automation schickt etwas nach außen (bereitet nur vor, Schleuse jedes Mal), Filter/Automation löschen, sehr viele Filter.
   - **Nicht möglich** (schwerer Verstoß) → Dialog „Das ist nicht möglich“ mit Begründung, Eintrag im Protokoll. Beispiele: Verschlüsselung, zweiten Faktor oder Schleuse abschalten; Nutzungsdaten senden; Teilen standardmäßig offen; Automation sendet ohne Bestätigung; heimliches Überwachen von Personen.
4. Ausführen ändert nur Einstellungen in `S.cfg` (kein Code wird erzeugt). Alles wird verschlüsselt synchronisiert wie der Rest.

Aktionen (Name · Felder):
- `contacts_add_filter` {name, rules[] {field: name|firm|role|branch|kind|event|where|email|phone|tags|date|last|vip, op: ist|enthält|nicht|vor|nach|leer|nicht_leer, value}} → `S.cfg.contactFilters[]`. Erscheint als Chip-Zeile in den Kontakten, Tippen filtert (UND), × entfernt (mit Hinweis).
- `contacts_remove_filter` {name}
- `voice_set` {style ruhig|neutral|lebhaft, rate 0.6–1.6, pitch 0.5–1.5, lang de-DE|en-US|en-GB} → `S.cfg.voice`, gilt für jede Sprachausgabe.
- `automation_create` {name, when {trigger kontakt_neu|termin_neu|aufgabe_erledigt|täglich|mail_neu, time HH:MM, filter}, then {action aufgabe_anlegen|notiz_anlegen|erinnern|kontakt_markieren|mail_entwurf|mail_senden|nachricht_senden|teilen, text mit Platzhaltern {name} {firma} {ereignis} {betreff} {aufgabe}, to, confirmEachTime}} → `S.cfg.automations[]` (+ on, runs, last). Nach außen gehende Aktionen öffnen jedes Mal die Schleuse.
- `automation_toggle` {name, mode an|aus|löschen}
- `view_set` {app, sort, group, density kompakt|normal|luftig} → `S.cfg.views` (Testversion: Dichte der Kontaktliste)
- `setting_set` {key, value} → `S.settings` (Sicherheits-Schlüssel sind durch die Grundsätze geschützt)

Beispielsätze (Regel-KI): „In meinen Kontakten will ich einen Filter für Kontakte von der Messe Brüssel aus Hamburg“, „Mach die Stimme ruhiger“,
„Wenn ein neuer Kontakt dazukommt, dann erstelle eine Aufgabe zum Nachfassen“ (→ Aufgabe „Nachfassen: {name}“), „Wenn jeden Morgen um 7 dann erinnere mich an die Tagesplanung“,
„Schalte die Verschlüsselung aus“ (→ nicht möglich), „automationen“ (Übersicht: an/aus, Filter, Stimme, KI-Server, Grundsätze).

Auslöser der Automationen: Vergleich des Zustands nach jedem Speichern (neue Kontakt-, Termin-, Mail-IDs, neu erledigte Aufgaben); „täglich“ prüft alle 30 s gegen die Uhrzeit, höchstens einmal pro Tag.

Echte App zusätzlich: Neue Konten starten **leer** (keine Beispielkontakte, -mails, -termine, keine simulierten Verbindungen). „Konto verbinden“ legt in der echten App keine Beispieldaten an, sondern meldet, dass die echte Verbindung gebaut wird.

Tests: `app/tests/ai.test.ts` (Kern), `tests/test-ki.js` (Testversion im Browser), `app/tests/e2e-web.mjs` (echte App: leeres Konto, KI-Filter, Ablehnung, Filter kommt verschlüsselt aufs zweite Gerät).

---

## Lauf 21.12.2026: Terminserien (serien.js)

Bisher galt jede Änderung an einem wiederkehrenden Termin für die ganze Serie, einzelne Termine ließen sich nicht verschieben. Jetzt verhält es sich wie in gängigen Kalendern.

### Verhalten
- **Termin-Fenster:** Klick auf einen Serientermin zeigt den **angeklickten** Tag und das Feld „Gilt für“: Nur diesen Termin (Vorgabe) · Diesen und alle folgenden · Alle Termine der Serie. Speichern und Löschen richten sich danach. „Wiederholt“ (Nie, Täglich, Wöchentlich) und „Endet am“ erscheinen nur, wenn mehr als ein Termin gemeint ist.
- **Neuer Termin:** „Wiederholt“ und „Endet am“ gibt es jetzt auch beim Anlegen von Hand (vorher nur per Satz und ohne Ende).
- **Ausgefallene Tage** stehen im Serien-Fenster als kleine Knöpfe („Fällt aus, antippen holt zurück“, höchstens die nächsten sechs).
- **Herausgelöster Termin:** trägt im Kalender „aus Serie gelöst“, das Fenster nennt Serie und ursprünglichen Tag, „Zurück in die Serie“ macht die Änderung ungeschehen.
- Nach jeder Änderung: Meldung mit „Rückgängig“.

### Sätze (`serienAi`, läuft vor den anderen Befehlen)
- „Verschiebe den Standup morgen auf 10 Uhr“, „Verschiebe die Teamrunde am Montag auf Dienstag“ → nur dieser Termin.
- „Verschiebe den Standup ab 15.1. auf 7 Uhr“ → dieser und alle folgenden. „Verschiebe alle Termine Teamrunde auf Donnerstag“, „… immer auf 9 Uhr“ → alle.
- „Verschiebe den Standup auf 9 Uhr“ (kein Tag genannt) → Rückfrage: Nur heute · Ab heute · Alle (Bezug ist der nächste Termin der Serie).
- „Standup am Freitag fällt aus“, „Übermorgen fällt der Standup aus“, „Lass den Standup morgen ausfallen“, „Sag den Standup am 12.1. ab“, „Lösche den Termin Standup am Montag“ → fällt aus. Ohne Tag: Rückfrage.
- „Standup am Freitag findet doch statt“ → zurück in die Serie.
- „Jeden Montag 9 Uhr Teamrunde bis 31.3.“, „Beende die Serie Teamrunde am 22.1.“, „Teamrunde endet am 22.1.“ → Ende setzen. „Welche Serien habe ich?“ → Liste.
- Gibt es am genannten Tag keinen Termin der Serie, sagt ORDO das und nennt den Rhythmus, statt zu raten.

### Regeln
- Ein bloßer Wochentag als Ziel meint die **Woche des verschobenen Termins** (Montag → „auf Dienstag“ = der Tag danach), nie einen vergangenen Tag. Nur eine Uhrzeit als Ziel lässt den Tag stehen.
- „Ab hier“ teilt die Serie: Die alte endet am Vortag, eine neue mit eigener ID beginnt. Ausfalltage und herausgelöste Termine ab diesem Tag gehen an die neue Serie. Ist es der erste Termin, wird einfach die ganze Serie geändert.
- „Alle“ mit neuem Wochentag verschiebt Beginn und Ausfalltage mit. Tägliche Serien behalten bei „Alle“ ihre Tage. Bereits herausgelöste Termine bleiben, wie sie sind.
- Ganze Serie löschen (Rückfrage bei Sätzen) entfernt auch herausgelöste Termine. Einen herausgelösten Termin löschen lässt den Tag in der Serie ausgefallen.
- Teilnehmer werden nicht benachrichtigt. In der richtigen App: Nachricht nur über die Schleuse.

### Datenfelder an `events[]`
- Serie: `rep 'd'|'w'`, `wd` (Wochentag 0–6, nur bei 'w'), `day` (Beginn), **neu** `ex[]` (ISO-Tage ohne Termin), **neu** `until` (letzter möglicher Tag, einschließlich).
- Herausgelöster Termin: normaler Termin ohne `rep`, **neu** `sid` (ID der Serie), `sday` (ursprünglicher Tag).
- Entspricht iCalendar: `ex` = EXDATE, `until` = UNTIL in der RRULE, `sid`/`sday` = gleiche UID mit RECURRENCE-ID. Alte Daten brauchen keine Umstellung.

### Fundstelle
- Regeln ohne Oberfläche (direkt übernehmbar): `seriesHas`, `seriesNext`, `seriesSkip`, `seriesRestore`, `seriesDetach`, `seriesChange`, `seriesSplit`, `seriesDelete`, `seriesApply`. Fenster: `eventForm`, `eventDialog`. Sätze: `serTarget` (Name, Tag, Reichweite), `serFind`, `serGoal`, `serienAi`.
- Alle Ansichten lesen weiter über `eventsOn(tag)`; dort werden Ausfalltage und Ende berücksichtigt (Kalender, Heute, Woche, Tagesplan, freie Zeiten, Erinnerungen).
- Nebenbei behoben: Ein vorausgefüllter neuer Termin („Termin daraus“ in einer Mail) öffnete zwar das Fenster, wurde beim Speichern aber nicht angelegt. Das Kalender-Kennzeichen ist in Tag- und Wochenansicht kein breiter Balken mehr.
- Tests: `tests/test-serien.js` (mit fester Uhr).

### Simuliert bzw. offen
- Nichts wird an echte Kalender übertragen (Verbindungen sind weiter nachgestellt). Rhythmen gibt es nur täglich und wöchentlich.

---

## Lauf 20.12.2026, Teil 4: Ausschnitt, Teamfläche, Notizen, Test-Login, Fenster (team.js, meet.html, notes.js, auth.js, ui.js)

### Ausschnitt (Snipping-Tool) – team.js, flaeche.js
- Aufrufen: `:ausschneiden` (auch „snip“, „screenshot“, wie `:markieren`) oder im Call der Knopf „Ausschnitt teilen“.
- Rechteck aufziehen → Leiste mit: **Im Call teilen**, **Zur Teamfläche**, Bereich daraus, Als Startscreen, Als Handy-Screen, Im Splitscreen, Hinzoomen, Mindmap daraus, Teilen …, Löschen.
- „Im Call teilen“: Schleuse (Inhalt, „nur dieser Ausschnitt, solange du teilst“), dann wird der Ausschnitt ein Bereich „Geteilt HH:MM“ und im Call gezeigt. Aus dem Call heraus: Call blendet sich aus, Ausschnitt aufziehen, „Im Call teilen“ bringt den Call zurück.

### Teamfläche – team.js, meet.html, ordo/meet.js
- Entsteht aus einem Ausschnitt („Zur Teamfläche“) oder aus jedem Bereich (Punkt-Menü „Zur Teamfläche machen“). Kennzeichen „Team“ mit Kürzeln der Anwesenden am Bereich; Klick öffnet die Verwaltung.
- Datenfeld am Bereich: `team = { code 'ABC-DEF-GHJ', wait (Wartebereich an), guestsEdit, members[] {id, name, kind 'mitglied'|'gast', state 'eingeladen'|'dabei', at} }`.
- **Mitglied** (hat ORDO): Einladung über die Schleuse („nichts außerhalb dieser Fläche“). Es legt die Fläche auf sein eigenes Whiteboard und arbeitet mit; Annahme ist in der Testversion simuliert (nach 2,5 s „dabei“).
- **Gast** (ohne Konto): Gast-Link + Code über die Schleuse. `meet.html` = „ORDO Meet“: Code und Name eingeben → Wartebereich → Host bekommt „… möchte als Gast“ mit **Reinlassen** → Gast sieht **nur** diese Fläche, kann Notizen anlegen, Notizen bearbeiten, Aufgaben abhaken und die Fläche erweitern (wenn „Gäste dürfen mitschreiben“). Falscher Code wird abgelehnt. „Teamfläche auflösen“ beendet jeden Gastzugang sofort.
- **Echtzeit:** Jede Änderung beim Host geht sofort an alle Gäste, jede Gast-Änderung sofort zum Host. Testversion: `BroadcastChannel('ordo-team')` zwischen Tabs desselben Browsers, der Host-Tab ersetzt den Server. Nachrichten: hello, wait, deny, snap (Stand der Fläche), add, edit, check, grow, bye, closed. **Richtige App:** derselbe Ablauf über einen Server-Raum je Teamfläche (WebSocket/Realtime), Mitglieder sehen die Fläche dauerhaft auf ihrem Whiteboard, Gäste über die Meet-Seite. Die Gast-Seite lädt keine anderen Daten.
- Abo/Bezahlung (Teamfläche nur im Abo) ist bewusst noch nicht eingebaut.

### Notizen an Zweigen – notes.js
- Hängt eine Notiz (oder ein Widget) an einem Mindmap-Zweig, ist sie auf dem Whiteboard unsichtbar, bis man genau diesen Zweig öffnet (darüberfahren/antippen). Klick daneben schließt den Zweig, die Notiz verschwindet wieder. Ausgewählte oder gerade bearbeitete Notizen bleiben sichtbar, ebenso beim Verknüpfen.
- Regel: Verweis in Liste mit Pfad P ist sichtbar, wenn die Mindmap offen ist und ihr offener Pfad mit P beginnt. Abschaltbar über `settings.attShowAlways`.

### Notizen-App und -Widget – notes.js (`:notizen`, Galerie „Notizen“)
- Alle Notizen (Typ sticky/text, eine Quelle, keine Kopien), neueste zuerst, mit Ort („Zweig Projekt › Ideen“, „Bereich …“, „auf dem Whiteboard“). Filter: An Zweigen, In Bereichen, Lose; Suche. Bearbeiten direkt in der App (ändert die Notiz auf dem Whiteboard live), Neue Notiz, Auf dem Whiteboard zeigen (öffnet auch den Zweig), An Zweig hängen, Löschen. Widget zeigt Anzahl und die drei neuesten.

### Test-Login mit Konto – auth.js
- Menü „Ich“: „Anmelden oder Konto erstellen“ (Name, E-Mail, Passwort ≥ 8 Zeichen); angemeldet: Name, „Abmelden“, „Konto löschen …“. Gibt es Konten und keine Sitzung, erscheint beim Start die Anmeldung (mit „Ohne Konto weiter“).
- Jedes Konto hat eigene Daten (Speicher-Schlüssel je E-Mail), also auch eigene Verbindungen. Beim ersten Konto können die bisherigen Daten übernommen werden.
- Passwort nur als gesalzener SHA-256-Hash im Browser. **Richtige App:** Anmeldung am Server (Passkey oder Passwort + zweiter Faktor), Sitzungen, Daten serverseitig verschlüsselt je Konto. Echte Verbindungen (OAuth bei Google, Microsoft …) hängen dann am Konto.

### Verschieben und Fenstergrößen – ui.js
- Objekte lassen sich jetzt auch an Knöpfen, Beschriftungen, Listen und Bereichs-Titeln greifen: unter 6 px Bewegung = Klick, darüber = Verschieben (der Klick wird dann unterdrückt). Größere Anfasser zum Größerziehen, am Handy beim ausgewählten Objekt immer sichtbar.
- Jedes Fenster lässt sich aufziehen: Dialoge (Kontakt anlegen, Termin, Mail schreiben, Schleuse, Teamfläche …) an allen vier Kanten und Ecken, Seitenleiste (Kontakte, Meldungen …) links und an den linken Ecken, Call-Seitenleiste und Einrichtung links. Größe der Dialoge wird je Dialog gemerkt; Doppelklick auf eine Kante setzt zurück.

### Sonstiges
- Pfade in index.html und meet.html sind jetzt relativ (`ordo/…`), damit die Testversion auch unter einem Unterordner läuft (z. B. GitHub Pages).
- Tests: `tests/test-team.js` (17 Prüfungen), `tests/test-notes.js` (22 Prüfungen).

---

## Lauf 20.12.2026, Teil 3: Verbindungen und zusammengeführte Apps (hub.js, hub2.js, hub.css)

Ziel: Jede Art von Dienst (Mail, Kalender, Kontakte, Telefon, Nachrichten, Dateien) hat **eine** App in ORDO, die alle verbundenen Konten zusammen zeigt. Jeder Eintrag trägt ein Herkunfts-Kennzeichen, man kann nach Plattform und nach Konto filtern, und Schreiben/Anrufen/Teilen geht über jedes verbundene Konto.

**Was in der Testversion simuliert ist:** Die Anmeldung bei den Diensten (OAuth bzw. Zugangsdaten) und die Synchronisation. Jedes verbundene Konto liefert Beispieldaten. Senden, Anrufen und Teilen laufen echt durch die Schleuse und das Protokoll, gehen aber nicht wirklich raus. Echt sind: Konten-Verwaltung, Zusammenführung, Kennzeichen, Filter, Suche, Auswahl des Absender-Kontos, Ausblenden, Trennen, Speicherung.

### Datenmodell (neu)
- `accounts[]`: `{ id, cat: 'mail'|'kalender'|'kontakte'|'telefon'|'nachrichten'|'dateien', prov (Anbieter-Schlüssel), label (Adresse, Nummer oder Name), on (in Ansichten sichtbar), at (verbunden seit ISO) }`
- Anbieter-Katalog `PROV` (hub.js): Name, Kürzel fürs Kennzeichen, Farbton, welche Kategorien er liefert. Enthalten: Gmail, Outlook, iCloud Mail, GMX, WEB.DE, eigener IMAP-Server; Google/Outlook/iCloud Kalender; Google/Outlook Kontakte, Handy-Adressbuch, LinkedIn, Messe-Modus, vCard-Import; Handy, Festnetz, Teams, Zoom; WhatsApp, Signal, Slack, Teams, SMS, LinkedIn; Google Drive, OneDrive, Dropbox, iCloud Drive; ORDO selbst (Firmenarchiv, eigene Kontakte).
- Jeder Datensatz bekommt `acc` (Konto-ID): `mail[].acc`, `events[].acc` (ohne Angabe: erster Kalender), `calls[] {acc, who, num, dir in|out|missed, at, dur}`, `chats[] {acc, with, msgs[] {me, t, at}, read}`, `files[] {acc, name, kind, size, at, path, text}`.
- Kontakte: `contacts[].src` = Liste der Konto-IDs, aus denen der Kontakt stammt (ein Kontakt kann aus mehreren Quellen zusammengeführt sein). Fehlt `src`, wird sie abgeleitet: ORDO immer, Messe bei `event`, vCard-Import bei Schlagwort „Import“, Handy bei Telefonnummer, LinkedIn bei Profil-Link usw. (`contactSrc`).

### Herkunfts-Kennzeichen
Kleines Pastell-Kästchen mit Kürzel (z. B. „G“, „O“, „WA“, „in“), Tooltip und Screenreader-Text „aus Anbieter · Konto“ (`srcBadge`). Steht bei jeder Mail, jedem Termin, jedem Kontakt (alle Quellen nebeneinander), jedem Anruf, jeder Unterhaltung, jeder Datei und in jedem Filter-Chip. Keine Original-Logos (Markenrecht); die richtige App kann lizenzierte Icons nutzen.

### Verbindungen-App (`:verbindungen`, Widget „Verbindungen“)
- Pro Kategorie die verbundenen Konten mit Kennzeichen, Adresse und „seit“.
- **Konto verbinden**: Anbieter wählen → Adresse/Name angeben → Schleuse („Lesezugriff auf … bei …“, „ORDO schickt nichts an …, außer du gibst es einzeln frei“) → Konto angelegt, Protokolleintrag. Richtige App: hier startet OAuth bzw. die Zugangsdaten-Abfrage beim Anbieter; die Schleuse kommt **vor** der Anmeldung.
- **sichtbar** (Schalter): Konto bleibt verbunden, erscheint aber nicht in den Ansichten (Mail, Kalender auch in Widgets, Kontakte-Kennzeichen …).
- **Trennen** (mit Rückfrage): entfernt das Konto und alles, was nur von dort kam; eigene Notizen/Aufgaben bleiben. ORDO-eigene Quellen und der Messe-Modus sind nicht trennbar.

### Mail (über alle Postfächer)
- Posteingang, Wichtig, Gesendet, Entwürfe über **alle** sichtbaren Postfächer zusammen, neueste zuerst.
- Filter: Plattform (Chips: Outlook, Gmail, …) und Adresse (Chips je Postfach); Suche über Absender, Empfänger, Betreff und Text aller Postfächer.
- Lesen zeigt Postfach + Absender. Aktionen: Antworten, Weiterleiten, Als Aufgabe, Aufs Whiteboard, Termin daraus, Kontakt, Wichtig, Löschen.
- **Schreiben**: Feld „Von“ mit allen verbundenen Postfächern. Antworten/Weiterleiten nehmen automatisch das Postfach, in dem die Mail ankam; „Neue Mail“ nimmt das gefilterte Postfach, sonst das erste. Senden → Schleuse mit Absender-Postfach in „Nicht enthalten“/Ziel → Protokoll → Gesendet.
- Fundstelle: `mailApp`, `composeMail`, `sendMail`, `mailVisible` in hub.js (ersetzen die Fassungen aus apps.js).

### Kalender (über alle Kalender)
- Jeder Termin zeigt seinen Kalender. Filter-Chips je Kalender in der Kopfzeile (nur in der Kalender-App; ausgeblendete Kalender verschwinden überall).
- Neuer/geänderter Termin: Feld „Kalender“ (alle verbundenen). Fundstelle: `eventsOn`, `evBtn`, `calNav`, `eventDialog` (umhüllt) in hub.js.

### Kontakte (alle Adressbücher)
- Liste zeigt bei jedem Kontakt die Kennzeichen aller Quellen; Filter-Chips nach Quelle (ORDO, Google, Outlook, Handy, LinkedIn, Messe). Detailansicht: „Aus …“ mit allen Quellen ausgeschrieben.
- Richtige App: Kontakte aus mehreren Quellen werden zu **einem** Kontakt zusammengeführt (gleicher Name oder gleiche E-Mail, wie beim vCard-Import), `src` sammelt die Quellen. Fundstelle: `contactSrc`, `srcBadges`, `contactSrcFilter` (hub.js), Liste/Detail in panels.js.

### Telefon (`:telefon`)
- Reiter: Anrufliste, Verpasst (mit Zahl), Favoriten (wichtige Kontakte und Kontakte mit Nummer), Tastenfeld. Filter nach Leitung (Handy, Festnetz, Teams …).
- Jeder Anruf: Kennzeichen der Leitung, Richtung, Dauer, Zeit; „Zurückrufen …“, „Als Kontakt“ für unbekannte Nummern (Quelle wird gesetzt).
- **Anrufen** (Liste, Favoriten, Tastenfeld, Kopfzeile „Anrufen …“ mit Name oder Nummer): Leitung wählen (bei mehreren) → Schleuse → Eintrag „Ausgehend“, Kontakt „zuletzt“ + Notiz „Anruf über …“. Fundstelle: `phoneApp`, `placeCall` (hub2.js).

### Nachrichten (`:nachrichten`)
- Alle Unterhaltungen aus WhatsApp, Slack, Teams, SMS, LinkedIn … in einer Liste, neueste zuerst, ungelesene fett, Kennzeichen je Dienst. Filter nach Plattform, Suche über Namen und Texte.
- Unterhaltung lesen, antworten („Antwort über WhatsApp …“) → Schleuse → Nachricht erscheint. „Neue Nachricht“: Dienst wählen, Empfänger (Vorschläge aus Kontakten), Text → Schleuse. Aktionen: Als Aufgabe, Aufs Whiteboard, Kontakt.
- Am Handy: Liste und Unterhaltung im Wechsel (Vollbild). Fundstelle: `chatApp`, `sendChat`, `newChat` (hub2.js).

### Dateien (`:dateien`)
- Dateien aller Speicher (OneDrive, Google Drive, Dropbox …) **plus Firmenarchiv** in einer Liste, mit Ordner, Speicher, Größe, Datum. Filter nach Speicher, Suche über Name, Ordner und Inhalt.
- Vorschau; „Aufs Whiteboard“ (Verknüpfung, Original bleibt im Speicher), „Ins Firmenarchiv“ (Ordner wählen, Kopie mit Aufbewahrung 10 Jahre), „Teilen …“ (Empfänger → Schleuse mit „Gültig bis“ in 14 Tagen). Fundstelle: `filesApp`, `allFiles`, `fileAct` (hub2.js).

### Überall
- Neue `:`-Befehle: `:telefon`, `:nachrichten`, `:dateien`, `:verbindungen` (mit Synonymen wie „whatsapp“, „drive“, „konten“). Neue Widgets in der Galerie: Telefon, Nachrichten, Dateien, Verbindungen.
- Test: `tests/test-hub.js` (40 Prüfungen inkl. Handy).


## Lauf 20.12.2026, Teil 2 (Wunschliste vom Vormittag)

Neue Dateien in der Testversion: `flaeche.js` (Werkzeuge über „:“, Markieren, Startscreen, Geräte-Screens,
Splitscreen, Fenstergrößen, Mindmap-Listen), `apps.js` (Widgets zu allem, Widget-Einstellungen, Apps in voller
Größe), `ai3.js` (KI deckt die Handgriffe ab), `tutorial.js` (interaktive Kurzeinführung, große Einrichtung),
`app2.css` (alle neuen Stile). Neue Datenfelder: `S.ui` (Fenstergrößen: pw, ph, split, callw, coachw),
`S.devices` (phone/tablet = ID des Geräte-Screens, phoneRect), `S.home` (Startscreen-Ausschnitt {x,y,w,h}),
`S.mail[]` ({from, addr, sub, body, at, read, star, box 'in'|'sent'|'draft', to}), `S.mailAccount`,
`S.setup` ({i, a: Antworten, done}), pro Widget `it.opt` ({title, style, view, filter, hideDone, only, rows, app,
kind/id für Verknüpfungen}) und `it.h` (Höhe).

### A. Keine Werkzeugleiste mehr, stattdessen „:“-Befehle
- Die Leiste an der Seite (Malen, Radieren, Bereich, Verknüpfen, Hinzufügen) ist entfernt.
- Beginnt eine Eingabe mit „:“, ist es ein Werkzeug oder eine Anwendung, keine Suche. „:“ allein zeigt alle Befehle mit Kurzbeschreibung;
  Tippfehler und Anfänge werden erkannt („:mal“ → :malen).
- Liste: :malen :radieren :verknüpfen :markieren :bereich :fertig :notiz :überschrift :mindmap :widget :datei :kalender :mail
  :aufgaben :kontakte :meldungen :archiv :karte :call :messe :split [ziel] :start :handy :tablet :alles :zurück :präsentieren
  :vorlagen :integrationen :sicherheit :einstellungen :dunkel :hell :rückgängig :suche [text] :einrichtung :tour :hilfe
- Ist ein Werkzeug aktiv, erscheint eine kleine Leiste (oben; am Handy unten) mit Namen, beim Malen Farben/Stärke, und „Fertig“. Esc beendet.

### B. Markieren
- „:markieren“, dann Rahmen ziehen (Maus oder Finger). Ausgewählt ist, was zu mindestens 60 % im Rahmen liegt.
- Aktionsleiste am Rahmen: Bereich daraus · Als Startscreen · Als Handy-Screen · Im Splitscreen · Hinzoomen · (mit Objekten:) Mindmap daraus · Teilen … (nur über die Schleuse) · Löschen (mit Rückfrage).

### C. Startscreen und Geräte-Screens
- Startscreen = gespeicherter Ausschnitt `S.home`; „Zur Mitte“/Logo fliegt dorthin. „:start“ oder „zeig mir den Startscreen“ zeigt ihn mit kurzem Rahmen „Startscreen“.
- Festlegen: Markieren → „Als Startscreen“ oder „aktuelle Ansicht als Startscreen“.
- Geräte-Screens: eigener Bereich auf der Fläche (`frame.device = 'phone'|'tablet'`, Handy 390×760, Tablet 820×600) mit vorbelegten Widgets.
  Öffnet man ORDO auf dem Handy, startet es in diesem Bereich (passend gezoomt). Alternativ ein markierter Ausschnitt (`phoneRect`).

### D. Splitscreen
- Zwei Hälften (Desktop links/rechts, Handy oben/unten). Links das aktive Whiteboard, rechts eine zweite Stelle derselben Fläche
  oder eine Anwendung (Kalender, Mail, Aufgaben, LinkedIn-Ansicht).
- Zweite Stelle: eigene Ansicht (verschieben, zoomen). Tippen ohne Ziehen in die andere Hälfte tauscht: dort wird gearbeitet.
- Trennlinie ziehen ändert die Aufteilung (20–80 %), wird gemerkt. ⇄ tauscht die Seiten, × schließt.
- Auslöser: „:split“, „:split kalender“, „splitscreen mit kalender“, „zeig die Messe daneben“, Markieren → „Im Splitscreen“, Punkt-Menü → „Im Splitscreen daneben“, „Neben das Whiteboard“ in jeder App.
- Umsetzung in der Testversion: die zweite Stelle ist eine laufend aktualisierte Kopie der Fläche; in der richtigen App besser zwei echte Ansichten desselben Datenmodells.

### E. Jedes Fenster lässt sich größer und kleiner ziehen
- Seitenleiste: an der linken Kante (Handy: oben) ziehen; Knopf „Groß öffnen“ öffnet sie über die ganze Breite.
- Dialoge: Ecke unten rechts. Call-Seitenleiste und Einrichtungskarte: linke Kante. Splitscreen: Trennlinie.
- Widgets: Ecke unten rechts, jetzt Breite und Höhe. Größen werden gespeichert.
- Die Einrichtungskarte weicht einer offenen Seitenleiste aus (am Handy blendet sie sich solange aus).

### F. Widgets zu allem, stark anpassbar, Klick öffnet die Anwendung komplett
- Galerie („:widget“): Kalender (Heute, 3 Tage, Woche, Monat), Mail, Aufgaben, Kontakte, Rechner, Timer, Fokus-Töne, Notiz,
  Meldungen, Firmenarchiv, Meine Karte, Call, Messe-Modus, Einstellungen, „Aus etwas Vorhandenem …“.
- Verknüpfungs-Widget zu jedem Objekt, Kontakt oder Archiv-Ordner („Widget für Clara“, „mach ein Widget aus den Verträgen“,
  Punkt-Menü „Als Widget auf die Startseite“). Klick öffnet das Original, nichts wird kopiert.
- „Widget anpassen“ (Punkt-Menü oder „passe den Kalender an“): Titel, Größe S/M/L/XL oder frei, Darstellung (Standard, Getönt, Umriss, Dunkel),
  Inhalt je Art: Kalender-Zeitraum; Aufgaben-Filter (offen, bis heute, Woche, delegiert) und Erledigte ausblenden; Mail: Posteingang/ungelesen/wichtig und Anzahl;
  Kontakte nach Ereignis, Branche oder Art; App-Auswahl; Timer-Standarddauer.
- Klick auf Überschrift oder Fläche eines Widgets (ohne Ziehen) öffnet die Anwendung in voller Größe; Klick auf eine Mail/einen Tag öffnet genau diese/n.

### G. Anwendungen in voller Größe
- Kalender: Tag/Woche/Monat, vor/zurück/heute, neuer Termin (Was, Tag, Uhrzeit, Mit), Termin anklicken zum Ändern oder Löschen,
  Tagesansicht mit freien Lücken, fälligen Aufgaben und „Plan für diesen Tag“.
- Mail: Ordner (Posteingang, Wichtig, Gesendet, Entwürfe), Liste, Lesebereich; Antworten, Neue Mail, Als Aufgabe, Aufs Whiteboard,
  Termin daraus, Kontakt öffnen, Wichtig. Senden immer über die Schleuse. Postfach verbinden über die Schleuse (Testversion: Beispiel-Postfach).
- Aufgaben: alle Listen zusammen, gruppiert nach Überfällig/Heute/Woche/Später/Ohne Datum/Erledigt; abhaken, Fälligkeit ändern, löschen,
  neue Aufgabe in natürlicher Sprache.
- Kontakte, Archiv, Meldungen, Karte, Einstellungen öffnen die Seitenleiste in voller Breite.
- Esc oder × schließt; „Neben das Whiteboard“ legt die App in den Splitscreen.

### H. Mindmap: Ebene 1 im Uhrzeigersinn, darunter Listen schräg daneben
- Erste Ebene wie bisher rundherum, oben links beginnend im Uhrzeigersinn.
- Ab der zweiten Ebene: Liste, die schräg unten neben dem Eltern-Eintrag beginnt (rechts davon, wenn der Zweig rechts liegt; links, wenn links)
  und Eintrag für Eintrag untereinander läuft. Abstand nach tatsächlicher Höhe. Eine senkrechte Leiste neben der Liste mit kurzen
  Querstrichen verbindet die Einträge; sie läuft nie über Schrift.
- Weitere Ebenen öffnen sich als neue Liste neben dem aktiven Eintrag. Kollidiert die Liste mit anderen Objekten, nimmt sie die andere Seite.

### I. KI kann alles, was man von Hand kann (ai3.js)
Zusätzlich zu den bisherigen Befehlen: Werkzeuge per Satz („ich will malen“, „markier einen Bereich“), Apps öffnen („öffne den Kalender“,
„Monatsansicht“, „neue Mail an Brandt“, „lies meine Mails“), Splitscreen („splitscreen mit kalender“, „beende splitscreen“),
Widgets („widget für …“, „passe … an“, „stell den kalender auf monat“, „blende erledigte aus“, „mach … größer/kleiner/getönt“),
Startscreen und Geräte („zeig mir den startscreen“, „aktuelle ansicht als startscreen“, „erstelle einen handy-screen“),
Einstellungen (Einrasten, Rolle, Tagesstart), Objekte (sperren/entsperren, Sichtbarkeit Team/Firma/nur ich),
Kontakte (wichtig, „alle 30 Tage melden“, Schlagwort, „Notiz zu Brandt: …“, löschen mit Rückfrage, vCard),
Meldungen („alle meldungen gelesen“), Archiv-Anfragen erlauben/ablehnen, Integrationen trennen,
Call (Mikro, Kamera, Hand, Teilen, Auflegen, Chat), Karten-Stufe, Einrichtung starten.
Wo eine Handlung schon als Knopf existiert, löst die KI genau diesen Knopf aus. So bleiben Hand und KI immer gleich.

### J. Interaktive Kurzeinführung (9 Schritte)
Jeder Schritt hat eine Aufgabe zum Selbermachen, die erkannt wird; dann geht es automatisch weiter (Überspringen möglich):
Fläche verschieben → „:“ tippen → Mindmap öffnen → Zweig öffnen (Liste) → Kalender-Widget öffnen → „:markieren“ → „:split“ → Überblick →
Angebot der großen Einrichtung. Die Abdunklung lässt Klicks durch, nur die Karte fängt sie.

### K. Große Einrichtung mit der KI (ca. 45–60 Minuten, 15 Kapitel, 31 Schritte)
Eine Karte unten rechts (am Handy unten) führt durch: Start · Name/Firma · Geräte (Mehrfachauswahl) → Handy-/Tablet-Screen anlegen →
etwas hineinziehen · Startscreen zeigen/festlegen · Mail-App wählen (Gmail/Outlook/Apple, über die Schleuse) → Mail-Widget → Postfach öffnen ·
Kalender wählen → Wochen-Widget → ersten Termin per Satz → Kalender öffnen · Öffentliches Profil: Splitscreen mit LinkedIn links und Karte rechts,
„Hier ist dein LinkedIn-Profil zum Übertragen der Daten. Soll ich das für dich übernehmen?“ → bei Ja werden Name, Rolle, Ort, Link, Über mich
übernommen → Sichtbarkeitsstufe wählen · Kontakte (vCard, Scan, per Satz) · „:“-Befehle üben (:malen, :radieren, :verknüpfen, :markieren),
jeweils mit Erkennung · Widgets (hinzufügen, anpassen, größer ziehen) · erste Mindmap · Splitscreen · Schleuse an einer Notiz erleben ·
Arbeitszeit · wichtige Person · Frage an die KI · Zusammenfassung.
- Nebenbei lernt man die Befehle: Wenn ORDO selbst etwas tut, tippt es den „:“-Befehl sichtbar in die Befehlszeile (z. B. „:split linkedin“, „:handy“, „:start“).
- Pause jederzeit; „:einrichtung“ macht beim gespeicherten Schritt weiter. Schritte erscheinen nur, wenn sie passen (Handy-Schritt nur bei Handy).
- In der Testversion simuliert: Mail- und Kalenderkonten, LinkedIn-Profil (Beispieldaten, kein echter Abruf). In der richtigen App müsste LinkedIn
  über eine offizielle Schnittstelle mit Zustimmung angebunden werden; Daten kommen nur herein, nichts geht hinaus.

## Lauf 20.12.2026

### 1. KI versteht deutlich mehr Sätze (Testversion: ai2.js, Funktion aiPre/aiLate)
Ablauf: Eingabe normalisieren → erweiterte Absichten prüfen (vor den festen Befehlen) → feste Befehle → kurz vor „nicht verstanden“ noch Rückfragen und Termin-Erkennung.

| Absicht | Beispiele | Ergebnis |
|---|---|---|
| Nächster Schritt | „Was soll ich als Nächstes tun?“, „Was ist heute wichtig?“ | Rangfolge: Termin in ≤ 90 Min (mit Vorbereitung) > überfällige Aufgaben > heute fällig > dringende Meldung > Geburtstag in ≤ 3 Tagen > Kontakt pflegen. Antwort: erster und zweiter Punkt, Knopf „Hin“. |
| Termine abfragen | „Hab ich morgen Termine?“, „Was steht nächste Woche an?“, „Termine am Mittwoch“, „Wann ist mein nächster Termin?“, „Wann ist der Friseur?“, „Habe ich heute noch was?“ | Liste der Termine (mit fälligen Aufgaben des Tages), Knopf „Plan machen“. Nur bei Fragesätzen, nie beim Anlegen. |
| Termin verschieben / absagen | „Verschieb den Termin Friseur auf Donnerstag 16 Uhr“, „Verschieb ihn auf Freitag“, „Sag den Friseur ab“ | Verschieben mit Warnung bei Überschneidung. Absagen nur nach Bestätigung (Hinweis: Teilnehmende werden nicht benachrichtigt). Serien: nur Hinweis. |
| Termin ohne Verb | „Morgen 9 Uhr Zahnarzt“, „Brandt morgen 14 Uhr“, „Plane ein Meeting mit Sara am Freitag um 11“ | Termin; ist der Rest ein Kontaktname → „Termin mit …“. |
| Aufgaben | „Wie viele Aufgaben sind offen?“, „Erledige Angebot Brandt“, „X ist erledigt“, „Öffne X wieder“, „Aufgaben für morgen“, „Füge X zu den Aufgaben hinzu“, „Was habe ich heute erledigt?“ | Abhaken setzt doneAt; unscharfe Suche nach dem Aufgabentext. |
| Tagesplan | „Plane meinen Tag“, „Mach mir einen Plan für morgen“ | Freie Lücken zwischen Terminen (Arbeitszeit aus Einstellungen), offene Aufgaben je 45 Min, überfällige zuerst; Ergebnis als Notiz; „passt nicht mehr rein“ wird genannt. |
| Call-Vorbereitung | „Bereite den Call mit Brandt vor“, „Ich habe gleich ein Meeting mit Clara“, Knopf „Vorbereiten“ im Kontakt | Rolle/Firma, wo kennengelernt, letzter Kontakt, letzte Notizen, offene Aufgaben zur Person/Firma, Unterlagen aus dem Archiv; Knopf „Als Notiz“. |
| Zusammenfassungen | „Fasse meine Notizen zusammen“, „Fass Kunde Nordwerk zusammen“, „Fasse Clara zusammen“, „Fasse die Meldungen zusammen“, „Zusammenfassung der Woche“, „Feierabend“/„Gute Nacht“ | Notizen: Anzahl je Bereich, häufige Themen, Notizen mit Frist. Mindmap: Zweige, Inhalte, Personen. Kontakt: Notizen, letzter Kontakt, Termine, Fundstellen. Feierabend: heute erledigt, offen geblieben, morgen als Erstes, Knopf „Als Notiz“. |
| Mindmaps aus Inhalten | „Mindmap aus der Messe“, „… aus meinen Aufgaben“, „… aus meinen Kontakten“, „… aus den Notizen“, „Mindmap Kontakte von der Messe“, „Mindmap zu Clara Vogt“ | Bereich → Zweige Kontakte, Notizen, Offen, Dateien, Termine. Aufgaben → Überfällig, Heute, Diese Woche, Später, Ohne Datum. Kontakte → nach Branche. Person → Notizen, Termine, Offen, Unterlagen, Auf der Fläche. Max. 6 Zweige × 6 Einträge; der Bereich selbst bleibt unverändert. |
| Rückfragen statt Raten | „Erstelle eine Mindmap“, „Termin“, „Erinnere mich“, „Lösche alles“, mehrdeutiger Name | Kurzer Dialog mit Optionen (erste Option vorn, „Abbrechen“ zuletzt) oder vorbefüllte Befehlszeile mit Beispiel. „Lösche alles“ wird nie ausgeführt; angeboten: erledigte Aufgaben oder leere Notizen entfernen. Mehrdeutig = zwei Treffer mit fast gleicher Punktzahl. |
| Bezüge | „Klebe Wichtig auf das“, „Mach daraus eine Aufgabe“, „Erinnere mich daran morgen um 8“, „Färbe die Notiz blau“, „Wer ist das?“ | „das/es/daraus/daran“ = zuletzt genanntes Objekt; „die Notiz“ = zuletzt genannte, sonst neueste Notiz. |
| Objekte bearbeiten | „Mach die Notiz grün“, „Kopiere die Notiz“, „Füge der Mindmap Reise einen Zweig Budget hinzu“, „Notiz an Kunde Nordwerk: Rabatt anbieten“ | Farbe nur für Notizen; Kopie weicht aus; Bereiche werden nicht kopiert; Notiz wird an die Mindmap gehängt. |
| Kontakte | „Neuer Kontakt Peter Lang von Lang GmbH, peter@lang.de“, „Ruf Clara an“, „Wer arbeitet bei Nordwerk?“, „Wen sollte ich mal wieder anrufen?“, „Was ist mit Clara?“, „Wann war das letzte Gespräch mit Brandt?“, „Wie viele Kontakte habe ich?“ | Satz wird zerlegt (Name, Firma nach von/bei/aus, E-Mail, Telefon); Dublette → vorhandenen Kontakt öffnen. Ereignis nur, wenn der Messe-Modus läuft. |
| Export | „Exportiere meine Kontakte“ | Nur über die Schleuse: Inhalt (Name, Firma, Rolle, E-Mail, Telefon), nicht enthalten (Notizen, Verläufe, Geburtstage), Ziel eigenes Gerät. |
| Rechnen und Zeit | „15 % Rabatt auf 80“, „Was kostet 3 mal 19,90“, „Wie lange noch bis Weihnachten / Silvester / Ostern / Wochenende / Feierabend“, „Tage bis 31.12.“ | Rabatt/Aufschlag mit Ersparnis; Ostern per Gauß-Formel; Feierabend aus Arbeitszeit. |
| Höflichkeit | „Moin“, „Guten Abend“, „Danke“, „Wie geht’s?“, „Wer bist du?“, „Kannst du mir helfen?“ | Kurze Antwort, Gruß spiegelt die Anrede, danach Tagesüberblick. |
| Vorschläge | leere Befehlszeile antippen | Bis zu 3 Vorschläge aus „Nächster Schritt“ über den Standardbefehlen. |

Sprachdetails, die man beim Nachbauen leicht falsch macht:
- „übermorgen“ nicht als „morgen“ oder „heute“ lesen; „bis Freitag“ ohne Rest „bis“ im Text.
- „Weihnachten“ enthält „nacht“: Modus-Befehle nur mit ganzen Wörtern erkennen.
- Datum am Satzende „31.12.“: den letzten Punkt nicht als Satzende entfernen.
- „Aufgaben für morgen“ ist eine Frage, keine neue Aufgabe namens „n für morgen“.
- Tippfehler-Korrektur darf echte Wörter nicht verbiegen („habe“ ≠ „hake“, „bereite“ ≠ „bereich“).
- „… anrufen“ nur als Call deuten, wenn kein anderes Verb davor steht („Lösche die Notiz Lieferant anrufen“).
- Bei gleichem Namen Bereich vor Mindmap bevorzugen.

### 2. Bereiche präsentieren (Testversion: more.js, startPresent)
- Auslöser: „präsentiere die Messe“, „Präsentation starten“.
- Alle Bereiche in Lesereihenfolge (oben nach unten, dann links nach rechts); Start beim genannten Bereich.
- Oberfläche (Kopfzeile, Werkzeuge, Zoom) blendet aus, alles außer dem aktuellen Bereich wird stark abgedunkelt.
- Steuerung: Pfeiltasten, Leertaste, Bild auf/ab, Knöpfe ‹ › in einer kleinen Leiste unten (Titel, „1 / 3“, „Ende“); Esc beendet.
- Am Ende werden Auf/Zu-Zustände und die vorige Ansicht wiederhergestellt. Läuft nur lokal (Protokolleintrag „eigenes Gerät“).

### 3. Aufgaben aus dem Call (more.js, callActions)
- Beim Beenden eines Calls werden Notizen mit Aufgaben-Signalwörtern (muss, bis, schicken, klären, prüfen, vorbereiten, nachfassen, anrufen, Termin, Angebot …) gesammelt, max. 6.
- Dialog „Aufgaben aus dem Call?“ mit Häkchen; Frist wird aus dem Text erkannt („bis Freitag“); Füllwörter („wir müssen“) fallen weg.
- Übernommen wird nur, was angehakt ist, nur in die eigene Liste, mit Quelle (Call-Titel).

### 4. Nachfassen nach der Messe (more.js)
- Beim Verlassen des Messe-Modus: Gibt es heute neue Kontakte mit Ereignis, die noch nicht gefragt wurden (Feld `fu`), kommt die Frage „Morgen um 9 ans Nachfassen erinnern?“.
- „Erinnern“ legt Erinnerung und Aufgabe „Messe-Kontakte nachfassen: Namen …“ für morgen an.

### 5. Gestaltung
- Beziehungen beim Darüberfahren: keine Linien quer über die Fläche mehr; verwandte Objekte bleiben hell und bekommen einen feinen Rahmen.
- Freistehende Titel (Mindmap, Bereich, Überschrift, Zweige) haben einen weichen Hof in Flächenfarbe, damit Verbindungslinien nie sichtbar über Schrift laufen.
- Mindmap zweite Ebene: Radius ×1,2 bei mehreren Unterzweigen, Fächer bis 190° (64° pro Zweig); keine Überlappung.
- Handy-Startansicht: alle lose liegenden Widgets (ohne Bereiche/Mindmaps) links oben bündig, Zoom 0,62–0,9, damit Text lesbar bleibt.
- Bereich öffnen am Handy: weniger Rand, größerer Zoom.
- Call: Seitenleiste schiebt die Kacheln zur Seite statt sie zu verdecken; am Handy bricht die Leiste um, „Beenden“ ist immer sichtbar; Seitenleiste am Handy blendet die Leiste aus.
- Meldungen liegen über der Call-Leiste bzw. am Handy oberhalb der Seitenleiste, nie darüber.
- Rückfrage-Dialoge: Optionen zuerst, „Abbrechen“ zuletzt.
- Begegnungen im Kontakt als schlichte Zeilen mit Datum, nicht als Haftnotizen.
- Wächst eine Aufgabenliste durch neue Einträge, weicht sie aus.

### 6. Hilfe und Einführung
- Hilfe: neuer Abschnitt mit den Beispielsätzen oben; Hinweis „Wenn etwas unklar ist, frage ich nach“.
- Einführung Schritt 2: „was steht morgen an?“, „mindmap aus der Messe“, „plane meinen Tag“.

### Was in der Testversion nur simuliert ist
Senden, Teilen, Integrationen, Calls mit echten Teilnehmenden, Delegation an Kolleg:innen und Speicherung (nur Browser). Die Abläufe und die Schleuse davor sind echt.
