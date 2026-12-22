# ORDO App

```bash
npm install
npm run build:web   # baut web/public, holt beim ersten Mal den ausführbaren Teil der Browser-KI (Prüfsumme fest)
npm run dev         # Server und App auf http://127.0.0.1:8780, Daten in ./data
```

Zwei Ausgaben aus demselben Quelltext:
- **Eigener Server** (`node web/build.mjs`): Konten, Abgleich zwischen Geräten, Klingeln bei Kontakten, Tische. Einrichtung in `docker-compose.yml`.
- **Base44** (`node web/build.mjs --base44=<App-Kennung>`): ohne Konten, alles im Tresor des Browsers, Tische per Link über `../base44/actors/Tisch`.

| Test | prüft |
|---|---|
| `npx vitest run` | Regeln, KI-Sätze, Verschlüsselung, Server |
| `npm run test:web` | App im Browser |
| `npm run test:call` | Anruf mit Konten |
| `npm run test:meet` | Base44-Ausgabe: Meet ohne Konto, Anruf aus dem Tresor, Browser-KI bis zum Laden |
| `npm run ki:pruefen` | echtes Ollama-Modell auf dem eigenen Rechner |
