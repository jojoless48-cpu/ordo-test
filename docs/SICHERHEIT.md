# Sicherheit von Unyo

Stand 22.12.2026. Diese Seite sagt, was geschützt ist, was nicht, und was noch fehlt. „Unhackbar“ gibt es nicht. **Vor dem öffentlichen Start muss eine unabhängige Fachfirma Server und Verschlüsselung prüfen.** Bisher haben nur wir selbst geprüft.

## Was geschützt ist

- **Deine Inhalte.** Notizen, Listen, Termine und Kontakte werden auf deinem Gerät verschlüsselt, bevor sie es verlassen. Der Server speichert nur Unlesbares. Auch gelöschte Einträge und Namen von Flächen sind verschlüsselt.
- **Dein Passwort.** Es verlässt das Gerät nie. Der Server bekommt nur einen daraus errechneten Nachweis. Verlangt ein manipulierter Server ein zu schwaches Rechenverfahren, bricht das Gerät ab.
- **Wer mitliest.** Den Schlüssel einer Fläche können nur Eingeladene öffnen. Der Server kann keinen eigenen Schlüssel unterschieben, keine Einladung fälschen und beim Schlüsselwechsel niemanden dazuschmuggeln. Voraussetzung: Die Fingerabdrücke wurden verglichen (siehe unten).
- **Wer geht, bleibt draußen.** Wird jemand entfernt, endet der Zugriff sofort. Die Fläche bekommt einen neuen Schlüssel, und alles wird neu verschlüsselt. Bricht das ab, geht es später weiter.
- **Alte oder erfundene Stände.** Liefert der Server eine ältere Fassung, eine erfundene Löschung oder lässt er etwas Bekanntes weg, merkt das ein Gerät, das den neueren Stand schon kannte. Es übernimmt ihn nicht.
- **Raten.** Nach 10 falschen Passwörtern wächst die Wartezeit: 30 Sekunden, 1 Minute, 2 Minuten bis 1 Stunde. Das gilt je Konto und Herkunft, damit Fremde dich nicht aussperren. Ein Neustart löscht es nicht.
- **Sitzungen.** Du siehst alle angemeldeten Geräte und kannst sie einzeln abmelden. Ein neues Passwort meldet alle anderen ab. (Der Server kann das; ob es schon in den Einstellungen steht, hängt vom Stand der Oberfläche ab.)
- **Die Web-App** lädt nichts von fremden Servern. Der Browser verweigert fremde und eingeschleuste Skripte.

## Was der Server trotzdem sieht

- deine E-Mail-Adresse und den Gerätenamen („Handy“)
- wann du angemeldet bist und wann du etwas änderst
- wie viele Einträge du hast und wie groß sie ungefähr sind
- wer mit wem eine Fläche teilt und welche Rechte er hat
- deine Internet-Adresse, solange du verbunden bist. Unyo schreibt sie nicht ins Protokoll; für die Bremse wird nur ein unkenntlicher Wert gespeichert.
- bei Anrufen: wer den Raum öffnet und wie viele verbunden sind. Bild und Ton nicht. Die Teilnehmer sehen gegenseitig ihre Internet-Adressen, weil sie direkt verbunden sind.

## Was NICHT geschützt ist

- **Ein verseuchtes Gerät.** Wer dein entsperrtes Gerät oder deinen Browser kontrolliert (auch Browser-Erweiterungen), liest mit.
- **Die ausgelieferte Web-App.** Der Server liefert auch das Programm aus, das verschlüsselt. Wer den Server übernimmt, könnte ein verändertes Programm schicken. Dagegen hilft keine Verschlüsselung im Browser, nur ein vertrauenswürdiger Betreiber oder später eine installierte, signierte App.
- **Schwache Passwörter.** Wer die Datenbank stiehlt, kann in Ruhe raten. Jeder Versuch ist absichtlich teuer, ein gutes Passwort bleibt aber deine wichtigste Verteidigung.
- **Was jemand schon gesehen hat.** Ein entferntes Mitglied kann behalten, was es vorher kopiert hat.
- **Neuigkeiten zurückhalten.** Der Server kann Änderungen verschweigen, die dein Gerät noch nie gesehen hat. Ein ganz neues Gerät kann auch einen insgesamt alten Stand nicht erkennen.
- **Wer etwas geschrieben hat.** „Geändert von“ und die Uhrzeit kommen vom Server. Mitglieder einer Fläche könnten sich mit seiner Hilfe füreinander ausgeben. „Nur lesen“ setzt der Server durch, nicht die Verschlüsselung.
- **Ob es ein Konto gibt.** Beim Registrieren steht da „E-Mail schon vergeben“, und Angemeldete können Adressen zum Einladen nachschlagen. Beides ist gebremst, nicht verhindert.
- **Ein vergessenes Passwort ohne Wiederherstellungsschlüssel.** Dann sind die Daten verloren. Niemand kann helfen.
- **Überlastung aus vielen Netzen.** Die Bremsen halten Einzelne auf, keinen großen Angriff.

## Fingerabdrücke vergleichen

Beim ersten Kontakt muss Unyo dem Server glauben, welcher Schlüssel zu einer Person gehört. Vergleicht den Fingerabdruck einmal persönlich oder am Telefon, nicht über Unyo selbst. Danach merkt sich das Gerät den Schlüssel. Ändert er sich, stoppt Unyo und fragt. Das ist harmlos, wenn die Person ein neues Konto hat. Es kann aber auch jemand sein, der sich dazwischenschaltet.

## Betrieb

- Anleitung steht oben in `app/docker-compose.yml`. Von außen erreichbar ist nur der HTTPS-Eingang (Caddy), nicht Datenbank und Server. Läuft der Anrufdienst mit (`--profile anrufe`), kommen seine Ports dazu.
- Geheimnisse einmal anlegen und außerhalb des Ordners aufbewahren. Wird `ORDO_SECRET` geändert, beginnen die Bremsen von vorn; Daten gehen nicht verloren.
- `ORDO_TRUST_PROXY` nur setzen, wenn der Server ausschließlich über den eigenen Proxy erreichbar ist. Sonst kann jeder seine Herkunft fälschen und die Bremse umgehen.
- Sicherungen laufen täglich. Inhalte darin sind verschlüsselt, E-Mail-Adressen nicht: Sicherungen wie Zugangsdaten behandeln und an einen zweiten Ort kopieren. Das Zurückspielen vor dem Start einmal üben.
- Nach dem Zurückspielen melden Geräte einen älteren Stand. Das ist dann richtig und muss bewusst bestätigt werden.
- System, Docker-Abbilder und Pakete regelmäßig aktualisieren (`npm audit`).

## Offene Punkte

1. Externe Prüfung vor dem Start.
2. E-Mail-Adressen werden nicht bestätigt. Jemand kann sich mit einer fremden Adresse registrieren; mit Bestätigung ließe sich auch „schon vergeben“ verbergen.
3. Kein zweiter Faktor (Passkey, Code) bei der Anmeldung.
4. Ein neues Passwort ändert den inneren Datenschlüssel nicht. Wer altes Passwort UND alte Datenbank hat, kann auch spätere eigene Daten öffnen, wenn er die neue Datenbank ebenfalls bekommt.
5. Der Wiederherstellungsschlüssel lässt sich noch nicht erneuern.
6. Konten von vor dieser Härtung funktionieren weiter, haben bei ihren alten Flächen aber den schwächeren Schutz gegen untergeschobene Schlüssel. Testkonten vor dem Start neu anlegen.
7. Während eines Schlüsselwechsels gelten kurz alte und neue Schlüssel zum Lesen. In dieser Zeit könnte ein entferntes Mitglied zusammen mit einem manipulierten Server noch etwas Falsches einschleusen.
8. Der Docker-Aufbau ist geschrieben und auf Fehler geprüft, aber noch nicht als Ganzes gestartet worden.

## Nachgeprüft mit Tests

`app/tests/security.test.ts` (Server, Anmeldung, Mengen), `security-keys.test.ts` (bösartiger Server, entferntes und bösartiges Mitglied), `security-csp.test.ts` (Schutzregeln im echten Browser), `foundation.test.ts` (Grundlagen).

## Programm, Post und Fotos
- **Zugangsdaten** liegen nur im verschlüsselten Tresor. Das Hauptprogramm bekommt sie je Aufruf und speichert sie nicht. Sie gehen direkt zum Anbieter, nie über einen Unyo-Server. TLS ab 1.2 mit gültigem Zertifikat ist Pflicht.
- Die Oberfläche darf nur acht feste Aufrufe (`haupt.cjs`, `ERLAUBT`), geprüft nach Fenster und Herkunft. Fehler kommen als Kürzel, ohne Inhalte.
- **Briefe** werden als Text gezeigt. HTML, Bilder und Zählpixel werden nie geladen. Links zeigen ihr echtes Ziel und öffnen außen. Eine Mail ist unterwegs **nicht** Ende-zu-Ende verschlüsselt; das steht in der Schleuse.
- Senden, Kontakte übertragen und Dateien speichern gehen nur durch die Schleuse. Das regelmäßige Abholen ist mit dem Verbinden freigegeben.
- **KI** kann Briefe lesen und vorbereiten, aber nicht senden. Was in einem Brief steht, erlaubt nichts.
- **Fotos** werden auf dem Gerät gelesen (Tesseract, ZXing, libheif, alles mitgeliefert). QR-Links werden gemerkt, nie von selbst geöffnet.
- **Offen:** Programm ist nicht unterschrieben. Weitergegebene Dateien (Excel, CSV, vCard) sind unverschlüsselt; das steht in der Schleuse. Noch kein Test mit echten Anbietern.
