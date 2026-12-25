# Die KI von Unyo

Stand 22.12.2026. Die KI läuft vollständig auf deinem Rechner. Es gibt keinen Anbieter, keinen Schlüssel und kein Werkzeug, das etwas verschickt.

## Zwei Stufen
1. **Ohne Modell** (immer da): Feste Regeln verstehen klare Sätze sofort, zum Beispiel „Zahnarzt morgen halb drei“, „Milch auf die Einkaufsliste“, „Verschieb den Zahnarzt auf Freitag“, „Wann habe ich Zeit?“, „Ruf Mira an“.
2. **Mit Modell** (freiwillig): Was die Regeln nicht sicher verstehen, geht an ein Modell auf diesem Rechner. Klare Sätze laufen weiter über die Regeln.

## Am einfachsten: im Browser
Einstellungen → „Sprachmodell benutzen“ → „Im Browser“ → „Laden“. Kostenlos, ohne Installation, danach auch ohne Internet. Geht mit aktuellem Chrome, Edge oder Safari am Computer. „Klein“ (Qwen3 1.7B, etwa 1 GB) oder „Gut“ (Qwen3 4B, etwa 2,3 GB). Die Modelldatei kommt einmal von huggingface.co, das ausführbare Stück liefert Unyo selbst. Code: `app/ai/browser.ts`, `app/web/src/ki/arbeiter.ts`. Mit einem echten Modell noch ungeprüft.

## Mit Ollama
| Arbeitsspeicher | Modell | Laden | Download | Lizenz |
|---|---|---|---|---|
| 8 GB | Qwen 3.5, 4B | `ollama pull qwen3.5:4b` | 3,3–4,0 GB | Apache 2.0, auch geschäftlich erlaubt |
| ab 16 GB | Qwen 3.5, 9B | `ollama pull qwen3.5:9b` | 6,6–7,6 GB | Apache 2.0, auch geschäftlich erlaubt |
| ab 16 GB, wenn sonst wenig läuft | Gemma 4, 12B | `ollama pull gemma4:12b` | 7,7–8,0 GB | Apache 2.0, auch geschäftlich erlaubt |

Warum so: Alle drei können Werkzeuge aufrufen, das braucht Unyo. Bei Deutsch liegt Gemma 4 12B in der EuroEval-Rangliste vorn (2,05; kleiner ist besser), Qwen 3.5 9B folgt mit 2,36. Für Werkzeug-Aufrufe wird Qwen 3.5 9B als stärker beschrieben, allerdings ohne veröffentlichte Zahlen für diese Größen. Für das 4B-Modell haben wir keine Deutsch-Messung gefunden. **Keines davon wurde mit Unyo getestet** (hier ließ sich kein Modell laden). Prüfe es selbst, siehe unten.

### Mac
1. Ollama von ollama.com laden, in „Programme“ ziehen, öffnen.
2. Programm „Terminal“ öffnen, `ollama pull qwen3.5:4b` eingeben, warten.
3. In Unyo unter Einstellungen die KI einschalten und das Modell wählen. Die Adresse bleibt `http://127.0.0.1:11434`.

### Windows
1. Ollama von ollama.com laden und installieren.
2. „Eingabeaufforderung“ öffnen, `ollama pull qwen3.5:4b` eingeben, warten.
3. Wie beim Mac, Schritt 3.

Die erste Antwort dauert länger, weil das Modell erst geladen wird. Danach bleibt es 30 Minuten bereit.

### Cloud-Modelle
Ollama bietet auch Modelle an, die bei Ollama im Internet laufen (Name endet auf `:cloud`). Unyo zeigt sie nicht an und benutzt sie nicht. Ganz abschalten: in `~/.ollama/server.json` `"disable_ollama_cloud": true` eintragen und Ollama neu starten.

### Von welcher Adresse öffnest du Unyo?
- **`http://127.0.0.1:8780` oder `http://localhost:8780`**: Nichts einzustellen. Ollama erlaubt diese Adressen mit jedem Port von sich aus.
- **Eine https-Adresse** (eigener Server), zwei Dinge:
  1. Ollama muss die Adresse kennen. Mac: `launchctl setenv OLLAMA_ORIGINS "https://deine-adresse.de"`, dann Ollama neu starten (nach einem Neustart des Mac noch einmal nötig). Windows: Ollama beenden, „Umgebungsvariablen für dieses Konto bearbeiten“, `OLLAMA_ORIGINS` mit deiner Adresse anlegen, Ollama starten. Trag nie `*` ein, sonst darf jede Website dein Modell benutzen.
  2. Chrome (seit Version 142) fragt, ob die Seite auf Programme auf diesem Gerät zugreifen darf. Einmal erlauben. Safari erlaubt solche Verbindungen von https-Seiten nicht; nimm dort `http://127.0.0.1:8780`.
- Am Handy gibt es kein Modell auf dem Gerät. Dort arbeiten die festen Regeln.

Andere Programme mit OpenAI-Schnittstelle (LM Studio, llama.cpp) gehen auch, zum Beispiel mit der Adresse `http://127.0.0.1:1234`. Diese müssen Anfragen aus dem Browser (CORS) selbst erlauben.

## Selbst prüfen
Im Ordner `app`: `npm run ki:pruefen` oder mit Namen `npm run ki:pruefen -- gemma4:12b`. 40 Sätze gehen direkt an dein Modell, in einer erfundenen Beispielwelt. Deine Daten werden nicht angefasst. Am Ende steht, wie viele richtig waren und was falsch gespeichert worden wäre.

## Was die KI nicht darf
- **Nur dieser Rechner**: Adresse nur http(s) auf 127.0.0.1, localhost oder [::1], ohne Benutzername, ohne fremde Pfade, ohne Weiterleitung.
- **Das Modell bekommt nur, was es sucht**, nicht alle Daten.
- **Erlaubnis kommt nur aus deinem Satz.** Fragst du etwas, hat das Modell gar kein Werkzeug zum Ändern. Löschen gibt es nur, wenn dein Satz Löschen verlangt. Text in einer Notiz kann daran nichts ändern.
- **Erst fragen**: Löschen, mehrere vorhandene Einträge auf einmal, jeder Überschreiben-Vorschlag des Modells, jeder Anruf durch das Modell und alles, was es nach dem Lesen deiner Inhalte anlegen will.
- **Zeiten rechnet Unyo**, nicht das Modell. Selbst gerechnete Zeiten, die nicht zum Satz passen, werden abgewiesen, ebenso erfundene Einträge.
- **Was geschehen ist, sagt Unyo**, nicht das Modell. Steht in einer Auskunft eine Zahl, die nicht in den Daten vorkommt, zeigt Unyo stattdessen das Gefundene. Erfundene Wörter ohne Zahl kann diese Prüfung nicht sicher erkennen.
- Verschlüsselung, Schleuse und Protokoll abschalten oder jemanden heimlich überwachen: wird abgelehnt.

## So liest Unyo Zeiten
„um 3“ heißt 15 Uhr (1 bis 6 gilt als Nachmittag), „06:00“ gilt wie geschrieben. „Mittwoch“ und „nächsten Mittwoch“ meinen den nächsten nach heute, „nächste Woche Mittwoch“ die Kalenderwoche danach. „heute Abend“ ist 19 Uhr. Beim Verschieben meint ein Wochentag die Woche des Termins. Die Antwort nennt immer Tag und Uhrzeit. Nicht möglich: „jeden ersten Montag im Monat“. Erinnerungen mit Uhrzeit werden ein kurzer Termin am Tagesfaden; einen Alarm gibt es nicht. Nur eine Frist ohne Tätigkeitswort („Bericht bis Freitag“, „Geschenk bis 20. März“) wird eine Aufgabe, fällig am letzten Tag. „fertig machen“, „fertig packen“ legen eine Aufgabe an; nur „X fertig“ oder „X ist fertig“ hakt ab.

## Wie gut es ist
Gemessen ohne Modell, erwartet ist immer der gespeicherte Endzustand:

| Sätze | erster Lauf | jetzt |
|---|---|---|
| 106 zurückgehaltene, geschrieben nach dem Parser | 67 richtig (63 %) | 106 |
| 44 neue Sätze nach der Nachbesserung | 31 richtig (70 %) | 44 |

Die rechte Spalte ist kein Maß für neue Sätze, denn an diesen wurde nachgebessert. Ehrlich zu erwarten sind bei frei formulierten Sätzen ohne Modell etwa 65–70 %. Die Sätze stammen von uns, nicht von echten Nutzern. Beim Rest fragt Unyo nach, ändert nichts oder legt etwas mit unpassendem Titel an; das nimmt „Rückgängig“ zurück.

## Aufbau (`app/ai`)
`text.ts` Wörter und Tippfehler · `zeit.ts` Zeit · `absicht.ts` was gemeint ist · `bezug.ts` welcher Eintrag · `tun.ts` ausführen · `entwurf.ts`, `lauf.ts` ein Satz = ein Schritt · `grundsaetze.ts` Verbote · `modell.ts` Verbindung · `werkzeuge.ts` Werkzeuge und Erlaubnis · `schleife.ts` Gespräch mit dem Modell. Jeder Fehler wird zuerst ein Satz in `tests/ai-saetze.ts`. Neue Notizen und Listen legt `tun.ts` in den freien sichtbaren Teil der Fläche (`AssistantDeps.sicht`, sonst eine feste Reihe).

## Quellen (abgerufen am 22.12.2026)
- Modelle: [qwen3.5:4b](https://ollama.com/library/qwen3.5:4b), [qwen3.5:9b](https://ollama.com/library/qwen3.5:9b), [alle Größen](https://ollama.com/library/qwen3.5/tags), [gemma4:12b](https://ollama.com/library/gemma4:12b)
- Deutsch: [Vergleich mit EuroEval-Werten, geprüft 7.12.2026](https://christophkind.de/blog/ollama-deutsch-beste-modelle) (Zweitquelle; gemessen mit ungekürzten Modellen, Ollama lädt verkleinerte)
- Werkzeug-Aufrufe: [Gemma 4 und Qwen 3.5 im Vergleich](https://www.betterclaw.io/blog/gemma-4-vs-qwen-3-5)
- Ollama: [Fragen und Antworten](https://docs.ollama.com/faq), [Cloud-Modelle](https://docs.ollama.com/cloud), [erlaubte Adressen im Einzelnen](https://localaimaster.com/blog/ollama-403-forbidden-cors) (Zweitquelle; die Ollama-Seite nennt nur 127.0.0.1 und 0.0.0.0)
- Browser: [Chrome, Zugriff auf lokales Netz](https://developer.chrome.com/blog/local-network-access?hl=de), [Berechtigungen im Einzelnen](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access), [Unterstützung je Browser](https://caniuse.com/mdn-http_mixed-content_allow_loopback_url)
