/* Startet den ORDO-Server.
   DATABASE_URL gesetzt → PostgreSQL, sonst eingebettetes Postgres (PGlite) im Ordner ./data.
   ORDO_SECRET muss in Produktion gesetzt sein (zufällige 32+ Zeichen). */
import { buildApp } from './app.js';
import { openPglite, openPostgres } from './db.js';

const port = Number(process.env.PORT ?? 8780);
const secret = process.env.ORDO_SECRET ?? '';
const host = process.env.HOST ?? '127.0.0.1';
/* Ohne echtes Geheimnis nur auf diesem Rechner: sonst liefe ein Server im Netz mit einem Wert, der im Quelltext steht. */
if ((process.env.NODE_ENV === 'production' || !['127.0.0.1', 'localhost', '::1'].includes(host)) && secret.length < 32) {
  console.error('ORDO_SECRET fehlt oder ist zu kurz (mindestens 32 Zeichen).');
  process.exit(1);
}
const db = process.env.DATABASE_URL ? await openPostgres(process.env.DATABASE_URL) : await openPglite(process.env.ORDO_DATA ?? './data');
/* Anrufe: ORDO_STUN / ORDO_TURN = Adressen mit Komma getrennt, ORDO_TURN_SECRET = static-auth-secret von coturn */
const list = (v?: string) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);
/* Kurzform: ORDO_DOMAIN + ORDO_TURN_SECRET reichen, wenn coturn auf demselben Server läuft (docker compose --profile anrufe) */
const dom = process.env.ORDO_DOMAIN, hasTurn = !!process.env.ORDO_TURN_SECRET;
const ice = {
  stun: list(process.env.ORDO_STUN ?? (dom && hasTurn ? `stun:${dom}:3478` : '')),
  turn: list(process.env.ORDO_TURN ?? (dom && hasTurn ? `turn:${dom}:3478?transport=udp,turn:${dom}:3478?transport=tcp` : '')),
  turnSecret: process.env.ORDO_TURN_SECRET || undefined,
};
/* Verbindungen: ORDO_MS_CLIENT_ID = Anwendungs-ID aus Microsoft Entra (Typ „Single-Page-Anwendung“, Umleitung https://<domain>/oauth.html) */
/* ORDO_GOOGLE_CLIENT_ID = OAuth-Client-ID aus der Google Cloud Console (Typ „Webanwendung“, Weiterleitung https://<domain>/oauth.html) */
const providers = {
  ...(process.env.ORDO_MS_CLIENT_ID ? { microsoft: { clientId: process.env.ORDO_MS_CLIENT_ID } } : {}),
  ...(process.env.ORDO_GOOGLE_CLIENT_ID ? { google: { clientId: process.env.ORDO_GOOGLE_CLIENT_ID } } : {}),
};
/* ORDO_TRUST_PROXY nur setzen, wenn der Server ausschließlich über den eigenen Proxy erreichbar ist (im Docker-Aufbau: uniquelocal) */
const app = await buildApp({ db, serverSecret: secret || 'nur-fuer-entwicklung-nicht-in-produktion', logger: true, ice, providers, trustProxy: process.env.ORDO_TRUST_PROXY || undefined, origins: list(process.env.ORDO_ORIGINS) });
await app.listen({ port, host });
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.once(sig, () => { void app.close().then(() => db.close()).finally(() => process.exit(0)); });
