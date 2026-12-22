# ORDO

Der rote Faden durch deinen Tag: Notizen, Listen, Kalender, Kontakte, eine lokale KI und Anrufe „am Tisch“ auf einer Fläche. Ende-zu-Ende verschlüsselt.

- App: https://ordo-0ca86a07.base44.app
- ORDO Meet (Anruf ohne Konto): https://ordo-0ca86a07.base44.app/meet

| Ordner | Inhalt |
|---|---|
| `app/` | die App: Oberfläche (`web`), KI (`ai`), Verschlüsselung und Anruf (`client`), eigener Server mit Konten (`server`) |
| `base44/` | Vermittlung für Anrufe auf Base44 (Actor „Tisch“) |
| `website/` | Website mit 3D und Newsletter |
| `docs/` | Bauplan, Anruf, KI, Sicherheit, Firma; `archiv/` = alter Stand |
| `.claude/agents/` | die Mitarbeiter |

Der volle alte Stand liegt im Zweig `voll-2026-12-22`.

## Veröffentlichen
Auf Base44 (App-Kennung 6b2aeb0230df19a80ca86a07): in der App `bash bauen.sh grundversion`, danach Checkpoint und Deploy. Das Skript holt den Quelltext von hier, baut und legt ihn nach `public/`.

## Auf dem eigenen Rechner
`app/starten.command` (Mac), `app/starten.bat` (Windows) oder `app/starten.sh`. Mehr in `app/README.md`.
