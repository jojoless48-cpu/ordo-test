# ORDO – echte App

Hier entsteht die echte ORDO-App. Die Testversion im Hauptordner bleibt die Vorlage für Abläufe und Design (`docs/UEBERTRAGUNG.md`).

## Grundsätze, die der Code erzwingt

- **Ende-zu-Ende-verschlüsselt:** Alle Inhalte werden auf dem Gerät verschlüsselt (AES-256-GCM). Der Server speichert nur Chiffretext. Er kennt weder Passwort noch Schlüssel.
- **Zero-Knowledge-Anmeldung:** Aus dem Passwort entstehen auf dem Gerät per Argon2id zwei Schlüssel. Der Anmeldeschlüssel geht an den Server, der Master-Schlüssel bleibt auf dem Gerät.
- **Teamflächen:** Jede Fläche hat einen eigenen Schlüssel, der für jedes Mitglied mit dessen öffentlichem Schlüssel verpackt wird (ECDH P-256 + HKDF). Der Server kann ihn nicht öffnen. Fingerabdrücke lassen sich vergleichen.
- **Rechte:** Besitzer, Bearbeiten, Lesen. Entfernte Mitglieder verlieren den Zugriff sofort.
- **Sync ohne stilles Überschreiben:** Jede Änderung trägt die Version, auf der sie beruht. Bei Konflikten wird nichts überschrieben.
- **Echtzeit:** Der WebSocket meldet nur „Fläche hat sich geändert“, nie Inhalte.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `server/src/app.ts` | API: Konten, Flächen, Mitglieder, Objekte, Echtzeit |
| `server/src/db.ts`, `schema.sql` | PostgreSQL (Produktion) oder PGlite (Entwicklung/Tests) |
| `client/src/crypto.ts` | Verschlüsselung (WebCrypto + Argon2id) |
| `client/src/client.ts` | Client für Web, App und Node: Anmeldung, Flächen, Sync |
| `tests/` | automatische Tests (`npm test`) |

## Starten

```bash
cd app
npm install
npm test          # alle Tests
npm run dev       # Server auf http://127.0.0.1:8780, Daten in ./data
```

## Eigener Server (z. B. Hetzner, Standort Deutschland)

1. Server mit Docker mieten, Domain darauf zeigen lassen.
2. `ORDO_SECRET=$(openssl rand -base64 48) POSTGRES_PASSWORD=$(openssl rand -base64 24) docker compose up -d`
3. Davor Caddy als HTTPS-Proxy: `ordo.deine-domain.de { reverse_proxy 127.0.0.1:8780 }`
4. Backups der Datenbank einrichten. Inhalte sind verschlüsselt, Zugangsdaten und Rechte aber nicht.
