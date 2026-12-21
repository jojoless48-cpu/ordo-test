# ORDO – echte App

Hier entsteht die echte ORDO-App. Die Testversion im Hauptordner bleibt die Vorlage für Abläufe und Design (`docs/UEBERTRAGUNG.md`).

## Grundsätze, die der Code erzwingt

- **Ende-zu-Ende-verschlüsselt:** Alle Inhalte werden auf dem Gerät verschlüsselt (AES-256-GCM). Der Server speichert nur Chiffretext. Er kennt weder Passwort noch Schlüssel.
- **Zero-Knowledge-Anmeldung:** Aus dem Passwort entstehen auf dem Gerät per Argon2id zwei Schlüssel. Der Anmeldeschlüssel geht an den Server, der Master-Schlüssel bleibt auf dem Gerät.
- **Teamflächen:** Jede Fläche hat einen eigenen Schlüssel, der für jedes Mitglied mit dessen öffentlichem Schlüssel verpackt wird (ECDH P-256 + HKDF). Der Server kann ihn nicht öffnen. Fingerabdrücke lassen sich vergleichen.
- **Rechte:** Besitzer, Bearbeiten, Lesen. Entfernte Mitglieder verlieren den Zugriff sofort.
- **Sync ohne stilles Überschreiben:** Jede Änderung trägt die Version, auf der sie beruht. Bei Konflikten wird nichts überschrieben.
- **Echtzeit:** Der WebSocket meldet nur „Fläche hat sich geändert“, nie Inhalte.
- **Wiederherstellung:** Beim Anlegen entsteht ein Wiederherstellungsschlüssel (13 Vierergruppen). Nur damit lässt sich bei vergessenem Passwort ein neues setzen. Ohne ihn sind die Daten verloren, weil niemand sonst sie entschlüsseln kann.
- **Sitzung auf dem Gerät:** Schlüssel liegen als nicht exportierbare CryptoKeys in IndexedDB. Die ORDO-Daten liegen zusätzlich im Browser-Speicher des Geräts, damit die App auch offline startet.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `server/src/app.ts` | API: Konten, Flächen, Mitglieder, Objekte, Echtzeit |
| `server/src/db.ts`, `schema.sql` | PostgreSQL (Produktion) oder PGlite (Entwicklung/Tests) |
| `client/src/crypto.ts` | Verschlüsselung (WebCrypto + Argon2id) |
| `client/src/call.ts`, `web/src/calls.ts` | Eigenes Anrufsystem: WebRTC direkt von Gerät zu Gerät, Verbindungsaufbau Ende-zu-Ende verschlüsselt, Sicherheitscode; Oberfläche „Personen & Anrufe“ |
| `web/src/connect.ts` | Echte Verbindungen: Microsoft 365 / Outlook (Mail, Kalender, Kontakte), Anmeldung direkt beim Anbieter (PKCE), nur lesen |
| `client/src/client.ts` | Client für Web, App und Node: Anmeldung, Flächen, Sync |
| `web/src/main.ts`, `bridge.ts` | Web-App: Anmeldung, Wiederherstellung, ORDO-Oberfläche mit verschlüsseltem Sync |
| `ai/` | KI: Aktionen, Grundsatz-Prüfung, austauschbares Modell (OpenAI-kompatibel: llama.cpp, vLLM, Ollama), Regel-KI ohne Modell. `npm run build:ki` baut daraus `../ordo/ki-core.js` |
| `web/build.mjs` | baut `web/public` aus der ORDO-Oberfläche (Hauptordner) und dem Sync |
| `tests/` | automatische Tests (`npm test`, Browser-Test `npm run test:web`) |

## Starten

```bash
cd app
npm install
npm test          # alle Tests
npm run build:web # Web-App bauen
npm run dev       # Server + Web-App auf http://127.0.0.1:8780, Daten in ./data
```

## Eigener Server (z. B. Hetzner, Standort Deutschland)

1. Server mit Docker mieten, Domain darauf zeigen lassen.
2. `ORDO_SECRET=$(openssl rand -base64 48) POSTGRES_PASSWORD=$(openssl rand -base64 24) docker compose up -d`
3. Davor Caddy als HTTPS-Proxy: `ordo.deine-domain.de { reverse_proxy 127.0.0.1:8780 }`
4. Backups der Datenbank einrichten. Inhalte sind verschlüsselt, Zugangsdaten und Rechte aber nicht.

## Anrufe im Betrieb

Ton und Bild laufen direkt zwischen den Geräten. In vielen Firmen- und Mobilfunknetzen braucht es dafür einen TURN-Server,
der die (verschlüsselten, für ihn unlesbaren) Pakete weiterreicht. Empfehlung: coturn auf demselben Server.

- Einfachster Weg: `ORDO_DOMAIN=ordo.deine-domain.de TURN_SECRET=$(openssl rand -hex 32) docker compose --profile anrufe up -d` (startet coturn mit, Firewall: 3478 UDP/TCP und 49160–49200 UDP öffnen).
- Von Hand: coturn mit `use-auth-secret`, `static-auth-secret=<geheim>`, `realm=ordo.deine-domain.de`, Ports 3478 (UDP/TCP) und 5349 (TLS) öffnen.
- ORDO: `ORDO_STUN=stun:ordo.deine-domain.de:3478`, `ORDO_TURN=turn:ordo.deine-domain.de:3478?transport=udp,turns:ordo.deine-domain.de:5349?transport=tcp`, `ORDO_TURN_SECRET=<geheim>`.
- Ohne TURN funktionieren Anrufe im selben Netz und bei den meisten Heimanschlüssen, aber nicht überall.

Tests: `npm run test:call` (Signale, echte Verbindung mit Testkamera, Oberfläche: einladen, anrufen, annehmen, ablehnen, auflegen).

## Verbindungen einrichten (Microsoft 365 / Outlook)

1. https://entra.microsoft.com → App-Registrierungen → Neue Registrierung. Kontotypen: „Konten in allen Organisationsverzeichnissen und persönliche Microsoft-Konten“.
2. Plattform „Single-Page-Anwendung“, Umleitungs-URI `https://<deine-domain>/oauth.html`.
3. API-Berechtigungen (delegiert): `User.Read`, `Mail.Read`, `Calendars.Read`, `Contacts.Read`, `offline_access`.
4. Anwendungs-ID (Client-ID) als `ORDO_MS_CLIENT_ID` setzen. Kein geheimer Schlüssel nötig und keiner erwünscht.

## Verbindungen einrichten (Google Kalender und Kontakte)

1. https://console.cloud.google.com → neues Projekt → „Google Calendar API“ und „People API“ aktivieren.
2. OAuth-Zustimmungsbildschirm: extern, App-Name ORDO, Bereiche `calendar.readonly` und `contacts.readonly` (beide „sensibel“, nicht „eingeschränkt“: Google prüft die App kurz, ohne kostenpflichtiges Gutachten). Bis zur Prüfung funktionieren bis zu 100 Testnutzer.
3. Anmeldedaten → OAuth-Client-ID → Webanwendung; autorisierter JavaScript-Ursprung `https://<deine-domain>`, Weiterleitungs-URI `https://<deine-domain>/oauth.html`.
4. Client-ID als `ORDO_GOOGLE_CLIENT_ID` setzen. Den geheimen Schlüssel braucht ORDO nicht.

Google-Zugänge gelten im reinen Browser-Verfahren etwa eine Stunde. Danach bittet ORDO beim nächsten Abgleich um eine kurze neue Anmeldung; die Daten bleiben. Dauerhafter Abgleich ohne erneutes Anmelden geht nur über den Server und kommt, wenn ihr das wollt. Gmail: Leserechte gelten bei Google als „eingeschränkt“; für eine öffentliche App verlangt Google dafür eine kostenpflichtige Sicherheitsprüfung. Kalender und Kontakte sind einfacher.

Test: `npm run test:connect` (gegen einen nachgebauten Microsoft-Server: Anmeldung mit PKCE, Kontakte über mehrere Seiten, Termine, Mails, erneuter Abgleich ohne Doppelte, Zugang nur verschlüsselt beim ORDO-Server).
