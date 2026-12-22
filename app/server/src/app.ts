/* ORDO Server: Konten (Zero-Knowledge), Flächen mit Mitgliedern, verschlüsselte Objekte, Echtzeit-Benachrichtigung.
   Grundsatz: Der Server sieht nie Klartext und nie einen Schlüssel. Er prüft nur, WER etwas lesen/schreiben darf. */
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import websocket from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import { uniqueViolation, type Db } from './db.js';
import { Flood, Gate, Guard, network } from './limits.js';
import { rooms } from './rooms.js';

const scrypt = promisify(scryptCb) as (pw: Buffer, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const SESSION_DAYS = 30;
const B64 = z.string().max(200_000).regex(/^[A-Za-z0-9+/=_-]*$/);
const ID = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const KV = z.number().int().min(1).max(1_000_000);
const EMAIL = z.string().trim().toLowerCase().email().max(254);

/* Anruf-Netz: STUN für direkte Verbindungen, optional eigener TURN-Server (coturn, „use-auth-secret“), der nur verschlüsselte Pakete weiterreicht */
export interface IceOptions { stun?: string[]; turn?: string[]; turnSecret?: string; ttlSeconds?: number }
/* Verbindungen zu Anbietern: nur öffentliche Kennungen. Die Anmeldung beim Anbieter läuft direkt im Browser (PKCE),
   Zugangsschlüssel des Anbieters erreichen den ORDO-Server nie unverschlüsselt. */
export interface ProviderOptions { microsoft?: { clientId: string; authority?: string; api?: string }; google?: { clientId: string; auth?: string; people?: string; calendar?: string; userinfo?: string } }
/* Obergrenzen je Konto gegen Vollschreiben und Überlasten; für einen eigenen Server frei wählbar */
export interface Limits { spaces: number; itemsPerSpace: number; bytesPerUser: number; membersPerSpace: number; sessions: number; socketsPerUser: number; registerPerHour: number; preloginPerHour: number; lookupsPerHour: number; burst: number; perSecond: number }
const LIMITS: Limits = { spaces: 50, itemsPerSpace: 50_000, bytesPerUser: 512 * 1024 * 1024, membersPerSpace: 50, sessions: 50, socketsPerUser: 20, registerPerHour: 30, preloginPerHour: 600, lookupsPerHour: 60, burst: 600, perSecond: 50 };
export interface AppOptions {
  db: Db; serverSecret: string; now?: () => number; ice?: IceOptions; providers?: ProviderOptions; limits?: Partial<Limits>;
  logger?: boolean | { stream: { write(s: string): void } };
  /** Nur setzen, wenn wirklich ein eigener Proxy davor steht (Adressen/Netze oder „uniquelocal“). Sonst könnte jeder seine Herkunft fälschen. */
  trustProxy?: string;
  /** Zusätzliche Herkünfte für den WebSocket (z. B. App-Hülle). Die eigene Adresse gilt immer. */
  origins?: string[];
  /** Ordner der gebauten Web-App */
  webRoot?: string;
}

/* Nur eigene Skripte und Daten. 'wasm-unsafe-eval' braucht Argon2 (WebAssembly); lokale Adressen braucht das KI-Modell auf dem eigenen Rechner. */
export function csp(host: string | undefined): string {
  const ws = host && /^[A-Za-z0-9.:[\]-]{1,260}$/.test(host) ? ` ws://${host} wss://${host}` : ''; // ältere Safari zählen WebSockets nicht zu 'self'
  return ["default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self'", `connect-src 'self'${ws} http://127.0.0.1:* http://localhost:* https://huggingface.co https://*.huggingface.co https://*.hf.co`, // die letzten drei: Modelldaten der Browser-KI, nur nach Freigabe in der Schleuse
    "img-src 'self' blob: data:", 'media-src blob:', "font-src 'self'", "manifest-src 'self'", "worker-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
}

interface Sock { send(s: string): void; close(code?: number, why?: string): void; ping(): void; terminate(): void; readyState: number; bufferedAmount: number }
interface Conn { sock: Sock; session: string; expires: number; alive: boolean }

class Full extends Error {}

export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const { db, serverSecret } = opts;
  const now = opts.now ?? Date.now;
  const lim: Limits = { ...LIMITS, ...opts.limits };
  /* Protokoll ohne Adressen, Suchteile, IP oder Datenbank-Details: dort könnten Geheimnisse und E-Mails stehen */
  const app = Fastify({
    logger: opts.logger ? {
      ...(typeof opts.logger === 'object' ? opts.logger : {}),
      serializers: {
        req: (r: FastifyRequest) => ({ method: r.method, route: r.routeOptions?.url ?? '(unbekannt)' }),
        err: (e: Error & { code?: string }) => ({ type: e.name, message: '', code: e.code ?? '', stack: (e.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).join('\n') }),
      },
    } : false,
    bodyLimit: 256 * 1024, requestTimeout: 60_000, trustProxy: opts.trustProxy ?? false,
  });
  const BIG = { bodyLimit: 4 * 1024 * 1024 };
  await app.register(websocket, { options: { maxPayload: 256 * 1024 } });
  app.addHook('onSend', async (req, reply) => {
    reply.header('content-security-policy', csp(req.headers.host));
    reply.header('strict-transport-security', 'max-age=31536000'); // wirkt nur über HTTPS
    reply.header('cross-origin-opener-policy', 'same-origin');
    reply.header('cross-origin-resource-policy', 'same-origin');
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('x-frame-options', 'DENY');
    reply.header('permissions-policy', 'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()');
    if (req.routeOptions.url?.startsWith('/api/')) reply.header('cache-control', 'no-store');
  });

  const guard = new Guard(db, serverSecret, now), flood = new Flood(lim.burst, lim.perSecond, now), gate = new Gate();
  const later = (reply: FastifyReply, retryAfter: number) => reply.code(429).header('retry-after', retryAfter).send({ error: 'too_many_attempts', retryAfter });

  /* Zugang: JEDE /api-Route braucht eine Sitzung, außer sie ist ausdrücklich öffentlich ({ config: { public: true } }).
     Entschieden wird nach der getroffenen Route, nicht nach der Adresse: „/%61pi/…“ trifft dieselbe Route.
     Geprüft wird vor dem Lesen des Inhalts, damit Unbekannte keine großen Daten schicken können. */
  app.addHook('onRequest', async (req, reply) => {
    if (!flood.hit(network(req.ip))) return later(reply, 1);
    if (req.headers.upgrade && !originOk(req.headers.origin, req.headers.host)) return reply.code(403).send({ error: 'bad_origin' });
    const url = req.routeOptions.url ?? '';
    if (!url.startsWith('/api/') || (req.routeOptions.config as { public?: boolean }).public) return;
    const s = await session(req);
    if (!s) return reply.code(401).send({ error: 'no_session' });
    Object.assign(req, { userId: s.userId, sessionHash: s.hash });
  });
  /* Browser schicken immer eine Herkunft mit; fremde Seiten dürfen keine Verbindung öffnen */
  function originOk(origin: string | undefined, host: string | undefined): boolean {
    if (!origin || opts.origins?.includes(origin)) return true;
    try { return new URL(origin).host === host; } catch { return false; }
  }
  const PUBLIC = { config: { public: true } };

  /* Web-App ausliefern (gebaut mit npm run build:web) */
  const pub = opts.webRoot ?? fileURLToPath(new URL('../../web/public', import.meta.url));
  if (existsSync(pub)) await app.register(fastifyStatic, { root: pub, index: ['index.html'], dotfiles: 'ignore' });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not_found' })); // die eingebaute Antwort schriebe die ganze Adresse ins Protokoll

  /* ---------- Hilfen ---------- */
  const sha = (s: string) => createHash('sha256').update(s).digest('hex');
  const newId = () => randomBytes(16).toString('base64url');
  async function hashAuth(authKey: string, salt?: Buffer): Promise<string> {
    const s = salt ?? randomBytes(16);
    const h = await gate.run(() => scrypt(Buffer.from(authKey, 'base64'), s, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }));
    return `${s.toString('base64')}:${h.toString('base64')}`;
  }
  async function checkAuth(authKey: string, stored: string): Promise<boolean> {
    const [s, h] = stored.split(':');
    if (!s || !h) return false;
    const again = (await hashAuth(authKey, Buffer.from(s, 'base64'))).split(':')[1] ?? '';
    const a = Buffer.from(again, 'base64'), b = Buffer.from(h, 'base64');
    return a.length === b.length && timingSafeEqual(a, b);
  }
  /* Gibt es das Konto nicht, wird trotzdem genauso lange gerechnet: sonst verriete die Antwortzeit, wer ein Konto hat. */
  const dummy = await hashAuth(randomBytes(32).toString('base64'));
  const checkMaybe = async (authKey: string, stored: string | null | undefined) => (await checkAuth(authKey, stored ?? dummy)) && !!stored;
  /* Unbekannte E-Mails bekommen ein stabiles Schein-Salz, damit man nicht herausfinden kann, wer ein Konto hat. */
  function fakeKdf(email: string) {
    return { alg: 'argon2id', salt: createHmac('sha256', serverSecret).update('kdf:' + email).digest().subarray(0, 16).toString('base64'), m: 65536, t: 3, p: 1 };
  }

  const bearer = (req: FastifyRequest) => { const h = req.headers.authorization; return h?.startsWith('Bearer ') ? h.slice(7) : ''; };
  interface Session { userId: string; hash: string; expires: number }
  async function sessionOf(tok: string): Promise<Session | null> {
    if (!tok || tok.length > 200) return null;
    const hash = sha(tok), t = now();
    const r = (await db.query<{ user_id: string; expires_at: string; last_seen: string | null }>('SELECT user_id, expires_at, last_seen FROM sessions WHERE token_hash = $1', [hash]))[0];
    if (!r || Number(r.expires_at) < t) return null;
    if (t - Number(r.last_seen ?? 0) > 3600_000) await db.query('UPDATE sessions SET last_seen = $2 WHERE token_hash = $1', [hash, t]);
    return { userId: r.user_id, hash, expires: Number(r.expires_at) };
  }
  const session = (req: FastifyRequest) => sessionOf(bearer(req));
  async function newSession(q: Db, userId: string, device: string) {
    const token = randomBytes(32).toString('base64url');
    await q.query('INSERT INTO sessions (token_hash, user_id, device, created_at, expires_at, last_seen) VALUES ($1,$2,$3,$4,$5,$4)', [sha(token), userId, device.slice(0, 80), now(), now() + SESSION_DAYS * 864e5]);
    await q.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash NOT IN (SELECT token_hash FROM sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2)', [userId, lim.sessions]);
    return token;
  }
  async function role(spaceId: string, userId: string, q: Db = db): Promise<string | null> {
    const r = await q.query<{ role: string }>("SELECT role FROM members WHERE space_id = $1 AND user_id = $2 AND status = 'active'", [spaceId, userId]);
    return r[0]?.role ?? null;
  }

  /* ---------- Echtzeit: wer ist mit welcher Fläche verbunden ---------- */
  const sockets = new Map<string, Set<Conn>>(); // userId -> Verbindungen
  const tell = (userId: string, msg: object) => { const m = JSON.stringify(msg); for (const c of sockets.get(userId) ?? []) if (c.sock.bufferedAmount > 1_000_000) c.sock.terminate(); else if (c.sock.readyState === 1) c.sock.send(m); }; // wer nicht abholt, füllt sonst den Speicher
  async function notify(spaceId: string, version: number) {
    for (const u of await db.query<{ user_id: string }>("SELECT user_id FROM members WHERE space_id = $1 AND status = 'active'", [spaceId])) tell(u.user_id, { type: 'changed', space: spaceId, version });
  }
  /* Beendete Sitzung = auch die offene Verbindung endet sofort */
  function hangUp(userId: string, which: (session: string) => boolean) { for (const c of [...sockets.get(userId) ?? []]) if (which(c.session)) c.sock.close(4401, 'no_session'); }
  const beat = setInterval(() => {
    for (const set of sockets.values()) for (const c of set) {
      if (c.expires < now()) c.sock.close(4401, 'no_session');
      else if (!c.alive) c.sock.terminate();
      else { c.alive = false; c.sock.ping(); }
    }
    flood.sweep();
  }, 30_000);
  const tidy = () => guard.cleanup().catch((e) => app.log.error(e));
  const hourly = setInterval(tidy, 3600_000); beat.unref(); hourly.unref();
  await tidy();
  app.addHook('onClose', async () => { clearInterval(beat); clearInterval(hourly); });

  /* ---------- Routen ---------- */
  app.get('/api/health', PUBLIC, async () => ({ ok: true }));

  app.post('/api/auth/prelogin', PUBLIC, async (req, reply) => {
    const { email } = z.object({ email: EMAIL }).parse(req.body);
    const wait = await guard.window('prelogin', network(req.ip), lim.preloginPerHour, 3600_000); if (wait) return later(reply, wait);
    const r = await db.query<{ kdf: string }>('SELECT kdf FROM users WHERE email = $1', [email]), fake = fakeKdf(email);
    return { kdf: r[0] ? JSON.parse(r[0].kdf) : fake };
  });

  const KdfZ = z.object({ alg: z.literal('argon2id'), salt: B64.min(16), m: z.number().int().min(8192).max(1 << 20), t: z.number().int().min(1).max(10), p: z.number().int().min(1).max(4) });
  const RegisterBody = z.object({
    email: EMAIL,
    authKey: B64.min(40),
    kdf: KdfZ,
    nameCt: B64.max(4000), encDataKey: B64, publicKey: B64, encPrivKey: B64,
    personal: z.object({ id: ID, metaCt: B64, wrappedKey: B64 }),
    recovery: z.object({ authKey: B64.min(40), encDataKey: B64 }),
    device: z.string().max(80).default('Gerät'),
  });
  app.post('/api/auth/register', PUBLIC, async (req, reply) => {
    const b = RegisterBody.parse(req.body);
    const wait = await guard.window('register', network(req.ip), lim.registerPerHour, 3600_000); if (wait) return later(reply, wait);
    const exists = await db.query('SELECT 1 FROM users WHERE email = $1', [b.email]);
    if (exists.length) return reply.code(409).send({ error: 'email_taken' });
    const id = newId(), authHash = await hashAuth(b.authKey), recHash = await hashAuth(b.recovery.authKey); // vor der Transaktion: rechnet lange
    try {
      return await db.tx(async (q) => {
        await q.query('INSERT INTO users (id,email,name_ct,auth_hash,kdf,enc_data_key,public_key,enc_priv_key,created_at,rec_hash,enc_data_key_rec) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
          [id, b.email, b.nameCt, authHash, JSON.stringify(b.kdf), b.encDataKey, b.publicKey, b.encPrivKey, now(), recHash, b.recovery.encDataKey]);
        await q.query("INSERT INTO spaces (id,kind,owner_id,meta_ct,created_at,used_bytes,used_items) VALUES ($1,'personal',$2,$3,$4,0,0)", [b.personal.id, id, b.personal.metaCt, now()]);
        await q.query("INSERT INTO members (space_id,user_id,role,wrapped_key,added_at) VALUES ($1,$2,'owner',$3,$4)", [b.personal.id, id, b.personal.wrappedKey, now()]);
        return { token: await newSession(q, id, b.device), userId: id };
      });
    } catch (e) {
      const u = uniqueViolation(e); if (u === null) throw e; // zwei gleichzeitige Anmeldungen mit derselben E-Mail
      return reply.code(409).send({ error: u === 'users_email_key' ? 'email_taken' : 'id_taken' });
    }
  });

  app.post('/api/auth/login', PUBLIC, async (req, reply) => {
    const b = z.object({ email: EMAIL, authKey: B64.min(40), device: z.string().max(80).default('Gerät') }).parse(req.body);
    const pass = await guard.attempt('login', b.email, req.ip); if (!pass.ok) return later(reply, pass.retryAfter);
    const r = (await db.query<{ id: string; auth_hash: string; enc_data_key: string; public_key: string; enc_priv_key: string; name_ct: string }>(
      'SELECT id, auth_hash, enc_data_key, public_key, enc_priv_key, name_ct FROM users WHERE email = $1', [b.email]))[0];
    if (!(await checkMaybe(b.authKey, r?.auth_hash)) || !r) return reply.code(401).send({ error: 'wrong_login' });
    await pass.success();
    return { token: await newSession(db, r.id, b.device), userId: r.id, keys: { encDataKey: r.enc_data_key, publicKey: r.public_key, encPrivKey: r.enc_priv_key, nameCt: r.name_ct } };
  });

  /* Passwort vergessen: Wer den Wiederherstellungsschlüssel hat, setzt ein neues Passwort. Alle Sitzungen enden. */
  app.post('/api/auth/recover/start', PUBLIC, async (req, reply) => {
    const b = z.object({ email: EMAIL, recAuthKey: B64.min(40) }).parse(req.body);
    const pass = await guard.attempt('recover', b.email, req.ip); if (!pass.ok) return later(reply, pass.retryAfter);
    const r = (await db.query<{ rec_hash: string | null; enc_data_key_rec: string | null }>('SELECT rec_hash, enc_data_key_rec FROM users WHERE email = $1', [b.email]))[0];
    if (!(await checkMaybe(b.recAuthKey, r?.rec_hash)) || !r) return reply.code(401).send({ error: 'wrong_recovery' });
    await pass.success();
    return { encDataKeyRec: r.enc_data_key_rec };
  });
  app.post('/api/auth/recover/finish', PUBLIC, async (req, reply) => {
    const b = z.object({ email: EMAIL, recAuthKey: B64.min(40), authKey: B64.min(40), kdf: KdfZ, encDataKey: B64, device: z.string().max(80).default('Gerät') }).parse(req.body);
    const pass = await guard.attempt('recover', b.email, req.ip); if (!pass.ok) return later(reply, pass.retryAfter);
    const r = (await db.query<{ id: string; rec_hash: string | null }>('SELECT id, rec_hash FROM users WHERE email = $1', [b.email]))[0];
    if (!(await checkMaybe(b.recAuthKey, r?.rec_hash)) || !r) return reply.code(401).send({ error: 'wrong_recovery' });
    await pass.success();
    const authHash = await hashAuth(b.authKey);
    await db.tx(async (q) => {
      await q.query('UPDATE users SET auth_hash = $2, kdf = $3, enc_data_key = $4 WHERE id = $1', [r.id, authHash, JSON.stringify(b.kdf), b.encDataKey]);
      await q.query('DELETE FROM sessions WHERE user_id = $1', [r.id]);
    });
    hangUp(r.id, () => true);
    return { ok: true };
  });

  app.post('/api/auth/logout', PUBLIC, async (req) => {
    const s = await session(req);
    if (s) { await db.query('DELETE FROM sessions WHERE token_hash = $1', [s.hash]); hangUp(s.userId, (h) => h === s.hash); }
    return { ok: true };
  });

  /* Ab hier nur mit Sitzung (siehe onRequest oben) */
  const uid = (req: FastifyRequest) => (req as FastifyRequest & { userId: string }).userId;
  const sid = (req: FastifyRequest) => (req as FastifyRequest & { sessionHash: string }).sessionHash;

  app.get('/api/me', async (req) => {
    const r = (await db.query<{ email: string; name_ct: string; public_key: string }>('SELECT email, name_ct, public_key FROM users WHERE id = $1', [uid(req)]))[0];
    return { userId: uid(req), email: r?.email, nameCt: r?.name_ct, publicKey: r?.public_key };
  });

  /* Passwort ändern: altes bestätigen; der Datenschlüssel bleibt gleich, nur neu verpackt. Alle Sitzungen enden, dieses Gerät bekommt eine neue. */
  app.post('/api/account/password', async (req, reply) => {
    const b = z.object({ oldAuthKey: B64.min(40), authKey: B64.min(40), kdf: KdfZ, encDataKey: B64, device: z.string().max(80).default('Gerät') }).parse(req.body);
    if (!(await confirmed(req, reply, b.oldAuthKey))) return reply;
    const authHash = await hashAuth(b.authKey), me = uid(req), old = sid(req);
    const token = await db.tx(async (q) => {
      await q.query('UPDATE users SET auth_hash = $2, kdf = $3, enc_data_key = $4 WHERE id = $1', [me, authHash, JSON.stringify(b.kdf), b.encDataKey]);
      await q.query('DELETE FROM sessions WHERE user_id = $1', [me]);
      return newSession(q, me, b.device);
    });
    for (const c of sockets.get(me) ?? []) if (c.session === old) { c.session = sha(token); c.expires = now() + SESSION_DAYS * 864e5; }
    hangUp(me, (h) => h !== sha(token));
    return { ok: true, token };
  });
  /* Passwort noch einmal prüfen. Gebremst: Mit einer gestohlenen Sitzung darf man es nicht durchprobieren können. */
  async function confirmed(req: FastifyRequest, reply: FastifyReply, authKey: string): Promise<boolean> {
    const pass = await guard.attempt('confirm', uid(req), req.ip); if (!pass.ok) { await later(reply, pass.retryAfter); return false; }
    const r = (await db.query<{ auth_hash: string }>('SELECT auth_hash FROM users WHERE id = $1', [uid(req)]))[0];
    if (!(await checkMaybe(authKey, r?.auth_hash))) { await reply.code(401).send({ error: 'wrong_login' }); return false; }
    await pass.success(); return true;
  }
  /* Konto löschen: mit allen eigenen Flächen. Nutzen andere eine davon, muss das ausdrücklich bestätigt werden. */
  app.post('/api/account/delete', async (req, reply) => {
    const b = z.object({ authKey: B64.min(40), deleteShared: z.boolean().default(false) }).parse(req.body), me = uid(req);
    if (!(await confirmed(req, reply, b.authKey))) return reply;
    const others = await db.tx(async (q) => {
      await q.query('SELECT id FROM spaces WHERE owner_id = $1 FOR UPDATE', [me]);
      const o = await q.query<{ space_id: string; user_id: string }>('SELECT m.space_id, m.user_id FROM members m JOIN spaces s ON s.id = m.space_id WHERE s.owner_id = $1 AND m.user_id <> $1', [me]);
      if (o.length && !b.deleteShared) return { shared: new Set(o.map((x) => x.space_id)).size, users: [] };
      await q.query('UPDATE spaces SET needs_rekey = TRUE WHERE id IN (SELECT space_id FROM members WHERE user_id = $1)', [me]);
      await q.query('DELETE FROM users WHERE id = $1', [me]);
      return { shared: 0, users: o.map((x) => x.user_id) };
    });
    if (others.shared) return reply.code(409).send({ error: 'owns_shared_spaces', count: others.shared });
    hangUp(me, () => true);
    for (const u of new Set(others.users)) tell(u, { type: 'spaces' });
    return { ok: true };
  });
  /* Geräte: id ist ein Teil des Hashes, damit lässt sich keine Sitzung übernehmen */
  app.get('/api/account/sessions', async (req) => {
    const rows = await db.query<{ token_hash: string; device: string; created_at: string; last_seen: string | null }>('SELECT token_hash, device, created_at, last_seen FROM sessions WHERE user_id = $1 AND expires_at > $2 ORDER BY created_at DESC', [uid(req), now()]);
    return { sessions: rows.map((r) => ({ id: r.token_hash.slice(0, 32), device: r.device, createdAt: Number(r.created_at), lastSeen: Number(r.last_seen ?? r.created_at), current: r.token_hash === sid(req) })) };
  });
  app.delete('/api/account/sessions/:sid', async (req, reply) => {
    const { sid: x } = z.object({ sid: z.string().regex(/^[0-9a-f]{32}$/) }).parse(req.params);
    const gone = await db.query('DELETE FROM sessions WHERE user_id = $1 AND substr(token_hash, 1, 32) = $2 RETURNING token_hash', [uid(req), x]);
    if (!gone.length) return reply.code(404).send({ error: 'not_found' });
    hangUp(uid(req), (h) => h.startsWith(x));
    return { ok: true };
  });
  app.get('/api/account/kdf', async (req) => {
    const r = (await db.query<{ kdf: string; enc_data_key: string }>('SELECT kdf, enc_data_key FROM users WHERE id = $1', [uid(req)]))[0];
    return { kdf: r ? JSON.parse(r.kdf) : null, encDataKey: r?.enc_data_key ?? null };
  });

  /* Öffentlichen Schlüssel eines Kontakts holen, um ihm eine Fläche zu verschlüsseln.
     Verrät, ob es das Konto gibt: deshalb nur angemeldet und stark begrenzt. POST, damit die E-Mail in keinem Protokoll landet. */
  app.post('/api/users/key', async (req, reply) => {
    const { email } = z.object({ email: EMAIL }).parse(req.body);
    const wait = await guard.window('lookup', uid(req), lim.lookupsPerHour, 3600_000); if (wait) return later(reply, wait);
    const r = (await db.query<{ id: string; public_key: string }>('SELECT id, public_key FROM users WHERE email = $1', [email]))[0];
    if (!r) return reply.code(404).send({ error: 'not_found' });
    return { userId: r.id, publicKey: r.public_key };
  });

  /* wer den Flächenschlüssel verpackt hat: das Gerät prüft damit, dass er wirklich von dieser Person kommt */
  const byOf = (r: { by_id: string | null; by_email: string | null; by_key: string | null }) => r.by_id ? { userId: r.by_id, email: r.by_email, publicKey: r.by_key } : null;
  const SPACE_SQL = `SELECT s.id, s.kind, s.owner_id, s.meta_ct, s.version, s.key_version, s.prev_ct, s.needs_rekey, m.role, m.wrapped_key, u.id AS by_id, u.email AS by_email, u.public_key AS by_key
    FROM spaces s JOIN members m ON m.space_id = s.id LEFT JOIN users u ON u.id = m.invited_by WHERE m.user_id = $1 AND m.status = $2 ORDER BY s.created_at`;
  async function spacesOf(userId: string, status: 'active' | 'invited') {
    const rows = await db.query<{ id: string; kind: string; owner_id: string; meta_ct: string; version: string; key_version: number; prev_ct: string | null; needs_rekey: boolean; role: string; wrapped_key: string; by_id: string | null; by_email: string | null; by_key: string | null }>(SPACE_SQL, [userId, status]);
    return rows.map((r) => ({ id: r.id, kind: r.kind, ownerId: r.owner_id, metaCt: r.meta_ct, version: Number(r.version), role: r.role, wrappedKey: r.wrapped_key, keyVersion: r.key_version, prevCt: r.prev_ct, needsRekey: r.needs_rekey, by: byOf(r) }));
  }
  app.get('/api/spaces', async (req) => ({ spaces: await spacesOf(uid(req), 'active') }));
  app.get('/api/invitations', async (req) => ({ invitations: await spacesOf(uid(req), 'invited') }));

  app.post('/api/spaces', async (req, reply) => {
    const b = z.object({ id: ID, metaCt: B64, wrappedKey: B64 }).parse(req.body), me = uid(req);
    try {
      return await db.tx(async (q) => {
        await q.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [me]); // gleichzeitige Anfragen zählen nacheinander
        const n = Number((await q.query<{ n: string }>('SELECT count(*) AS n FROM spaces WHERE owner_id = $1', [me]))[0]!.n);
        if (n >= lim.spaces) return reply.code(413).send({ error: 'quota_spaces' });
        await q.query("INSERT INTO spaces (id,kind,owner_id,meta_ct,created_at,used_bytes,used_items) VALUES ($1,'team',$2,$3,$4,0,0)", [b.id, me, b.metaCt, now()]);
        await q.query("INSERT INTO members (space_id,user_id,role,wrapped_key,added_at) VALUES ($1,$2,'owner',$3,$4)", [b.id, me, b.wrappedKey, now()]);
        return { ok: true };
      });
    } catch (e) { if (uniqueViolation(e) === null) throw e; return reply.code(409).send({ error: 'id_taken' }); }
  });

  app.get('/api/spaces/:id/members', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params);
    if (!(await role(id, uid(req)))) return reply.code(404).send({ error: 'not_found' });
    const rows = await db.query<{ user_id: string; role: string; email: string; public_key: string; status: string }>(
      'SELECT m.user_id, m.role, m.status, u.email, u.public_key FROM members m JOIN users u ON u.id = m.user_id WHERE m.space_id = $1 ORDER BY m.added_at', [id]);
    return { members: rows.map((r) => ({ userId: r.user_id, role: r.role, email: r.email, publicKey: r.public_key, status: r.status })) };
  });

  /* Alles, was Mitglieder oder Schlüssel ändert, sperrt zuerst die Fläche: Änderungen laufen nacheinander, nie halb. */
  const lockSpace = async (q: Db, id: string) => (await q.query<{ kind: string; version: string; key_version: number; owner_id: string; used_bytes: string | null; used_items: string | null }>(
    'SELECT kind, version, key_version, owner_id, used_bytes, used_items FROM spaces WHERE id = $1 FOR UPDATE', [id]))[0];
  type Out = { code: number; body: object };
  const no = (code: number, error: string): Out => ({ code, body: { error } }), OK: Out = { code: 200, body: { ok: true } };

  /* Einladen: der Einladende hat den Flächenschlüssel bereits für das neue Mitglied verschlüsselt. Gilt erst, wenn die Person zustimmt.
     ownKey = Schlüssel des Besitzers mit seiner fortgeschriebenen Mitgliederliste (für den Server unlesbar); ownKeyWas verhindert, dass zwei Geräte sich überschreiben. */
  app.post('/api/spaces/:id/members', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params), me = uid(req);
    const b = z.object({ userId: ID, role: z.enum(['editor', 'viewer']), wrappedKey: B64, keyVersion: KV, ownKey: B64, ownKeyWas: B64 }).parse(req.body);
    const wait = await guard.window('invite', me, lim.lookupsPerHour, 3600_000); if (wait) return later(reply, wait);
    const r = await db.tx(async (q): Promise<Out> => {
      const sp = await lockSpace(q, id), mine = sp && await role(id, me, q);
      if (!sp || !mine) return no(404, 'not_found');
      if (mine !== 'owner') return no(403, 'only_owner');
      if (sp.kind !== 'team') return no(400, 'personal_space');
      if (b.userId === me) return no(400, 'owner_stays');
      if (sp.key_version !== b.keyVersion) return no(409, 'key_outdated');
      if (!(await q.query('SELECT 1 FROM users WHERE id = $1', [b.userId])).length) return no(404, 'not_found');
      const n = Number((await q.query<{ n: string }>('SELECT count(*) AS n FROM members WHERE space_id = $1 AND user_id <> $2', [id, b.userId]))[0]!.n);
      if (n >= lim.membersPerSpace) return no(413, 'quota_members');
      if (!(await q.query('UPDATE members SET wrapped_key = $3 WHERE space_id = $1 AND user_id = $2 AND wrapped_key = $4 RETURNING 1', [id, me, b.ownKey, b.ownKeyWas])).length) return no(409, 'members_changed');
      await q.query(`INSERT INTO members (space_id,user_id,role,wrapped_key,added_at,status,invited_by) VALUES ($1,$2,$3,$4,$5,'invited',$6)
        ON CONFLICT (space_id,user_id) DO UPDATE SET role = EXCLUDED.role, wrapped_key = EXCLUDED.wrapped_key, invited_by = EXCLUDED.invited_by`, [id, b.userId, b.role, b.wrappedKey, now(), me]);
      return OK;
    });
    if (r === OK) tell(b.userId, { type: 'spaces' });
    return reply.code(r.code).send(r.body);
  });
  app.post('/api/spaces/:id/accept', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params);
    const r = await db.query("UPDATE members SET status = 'active' WHERE space_id = $1 AND user_id = $2 AND status = 'invited' RETURNING 1", [id, uid(req)]);
    if (!r.length) return reply.code(404).send({ error: 'not_found' });
    tell(uid(req), { type: 'spaces' });
    return { ok: true };
  });

  /* Entfernen ohne Schlüsselwechsel: eigene Fläche verlassen, Einladung ablehnen, oder Notweg des Besitzers. Merkt vor, dass der Besitzer wechseln muss. */
  app.delete('/api/spaces/:id/members/:userId', async (req, reply) => {
    const { id, userId } = z.object({ id: ID, userId: ID }).parse(req.params), me = uid(req);
    const r = await db.tx(async (q): Promise<Out> => {
      const sp = await lockSpace(q, id);
      if (!sp || (userId !== me && !(await role(id, me, q)))) return no(404, 'not_found');
      if (userId !== me && sp.owner_id !== me) return no(403, 'only_owner');
      if (userId === sp.owner_id) return no(400, 'owner_stays');
      if ((await q.query('DELETE FROM members WHERE space_id = $1 AND user_id = $2 RETURNING 1', [id, userId])).length) await q.query('UPDATE spaces SET needs_rekey = TRUE WHERE id = $1', [id]);
      return OK;
    });
    if (r === OK) { tell(userId, { type: 'spaces' }); const o = (await db.query<{ owner_id: string }>('SELECT owner_id FROM spaces WHERE id = $1', [id]))[0]; if (o && o.owner_id !== userId) tell(o.owner_id, { type: 'spaces' }); }
    return reply.code(r.code).send(r.body);
  });

  /* Schlüsselwechsel, Schritt 1 – ganz oder gar nicht: Mitglied entfernen, neuer Schlüssel für alle Verbleibenden, neue Version.
     Ab hier weist der Server alles ab, was noch mit dem alten Schlüssel geschrieben wird. */
  app.post('/api/spaces/:id/rekey', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params), me = uid(req);
    const b = z.object({ keyVersion: KV, metaCt: B64, prevCt: B64, ownKey: B64, remove: ID.optional(), wraps: z.array(z.object({ userId: ID, wrappedKey: B64.max(4000) })).max(1000) }).parse(req.body);
    const r = await db.tx(async (q): Promise<Out> => {
      const sp = await lockSpace(q, id);
      if (!sp || !(await role(id, me, q))) return no(404, 'not_found');
      if (sp.owner_id !== me) return no(403, 'only_owner');
      if (b.remove === me) return no(400, 'owner_stays');
      if (b.keyVersion !== sp.key_version + 1) return no(409, 'key_outdated');
      const rest = (await q.query<{ user_id: string }>('SELECT user_id FROM members WHERE space_id = $1 AND user_id <> $2', [id, me])).map((x) => x.user_id).filter((x) => x !== b.remove);
      const got = new Map(b.wraps.map((w) => [w.userId, w.wrappedKey]));
      if (got.size !== b.wraps.length || got.size !== rest.length || rest.some((x) => !got.has(x))) return no(409, 'members_changed');
      if (b.remove) await q.query('DELETE FROM members WHERE space_id = $1 AND user_id = $2', [id, b.remove]);
      await q.query('UPDATE members SET wrapped_key = $3 WHERE space_id = $1 AND user_id = $2', [id, me, b.ownKey]);
      for (const [u, k] of got) await q.query('UPDATE members SET wrapped_key = $3, invited_by = $4 WHERE space_id = $1 AND user_id = $2', [id, u, k, me]);
      await q.query('UPDATE spaces SET key_version = $2, meta_ct = $3, prev_ct = $4, needs_rekey = FALSE WHERE id = $1', [id, b.keyVersion, b.metaCt, b.prevCt]);
      return { code: 200, body: { ok: true, members: [me, ...rest] } };
    });
    if (r.code === 200) for (const u of [...(r.body as { members: string[] }).members, ...(b.remove ? [b.remove] : [])]) tell(u, { type: 'spaces' });
    return reply.code(r.code).send(r.code === 200 ? { ok: true } : r.body);
  });
  /* Schritt 2 – in Häppchen, jederzeit fortsetzbar: Objekte mit altem Schlüssel holen und umgeschlüsselt zurückgeben. */
  const PAGE = `SELECT * FROM (SELECT t.*, sum(length(ct)) OVER (ORDER BY SORT) AS acc FROM (SELECT id, version, ct, deleted, updated_by, updated_at, key_version FROM items WHERE WHAT ORDER BY SORT LIMIT 1001) t) x WHERE acc - length(ct) < 8000000 ORDER BY SORT`;
  const page = (sort: string, what: string) => PAGE.replaceAll('SORT', sort).replace('WHAT', what); // nur feste Bausteine aus diesem Quelltext, nie Eingaben
  const SINCE = page('version', 'space_id = $1 AND version > $2 AND version <= $3'), OLD = page('id', 'space_id = $1 AND id > $2 AND key_version < $3');
  interface Row { id: string; version: string; ct: string; deleted: boolean; updated_by: string; updated_at: string; key_version: number }
  const item = (r: Row) => ({ id: r.id, version: Number(r.version), ct: r.ct, deleted: r.deleted, updatedBy: r.updated_by, updatedAt: Number(r.updated_at), keyVersion: r.key_version });
  app.get('/api/spaces/:id/rekey/items', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params), { after } = z.object({ after: z.union([ID, z.literal('')]).default('') }).parse(req.query);
    if ((await role(id, uid(req))) !== 'owner') return reply.code(403).send({ error: 'only_owner' });
    const kv = (await db.query<{ key_version: number }>('SELECT key_version FROM spaces WHERE id = $1', [id]))[0]!.key_version;
    return { keyVersion: kv, items: (await db.query<Row>(OLD, [id, after, kv])).slice(0, 500).map(item) };
  });
  app.post('/api/spaces/:id/rekey/items', BIG, async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params), me = uid(req);
    const b = z.object({ keyVersion: KV, items: z.array(z.object({ id: ID, version: z.number().int().min(1), ct: B64.min(1) })).max(500) }).parse(req.body);
    const r = await db.tx(async (q): Promise<Out> => {
      const sp = await lockSpace(q, id);
      if (!sp || sp.owner_id !== me) return no(403, 'only_owner');
      if (sp.key_version !== b.keyVersion) return no(409, 'key_outdated');
      // Hat inzwischen jemand geschrieben, stimmt die Version nicht mehr und das Objekt ist schon neu verschlüsselt
      for (const c of b.items) await q.query('UPDATE items SET ct = $4, key_version = $5 WHERE space_id = $1 AND id = $2 AND version = $3 AND key_version < $5', [id, c.id, c.version, c.ct, b.keyVersion]);
      const left = Number((await q.query<{ n: string }>('SELECT count(*) AS n FROM items WHERE space_id = $1 AND key_version < $2', [id, b.keyVersion]))[0]!.n);
      await q.query('UPDATE spaces SET prev_ct = CASE WHEN $2 = 0 THEN NULL ELSE prev_ct END WHERE id = $1', [id, left]);
      return { code: 200, body: { left } };
    });
    return reply.code(r.code).send(r.body);
  });

  /* Änderungen seit Version x holen, seitenweise: more = es gibt noch mehr, dann mit der gelieferten version weiterfragen.
     Erst die Version lesen, dann nur bis dorthin liefern: sonst ginge eine gleichzeitige Änderung verloren. */
  app.get('/api/spaces/:id/items', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params);
    const { since } = z.object({ since: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0) }).parse(req.query);
    if (!(await role(id, uid(req)))) return reply.code(404).send({ error: 'not_found' });
    const v = (await db.query<{ version: string; key_version: number }>('SELECT version, key_version FROM spaces WHERE id = $1', [id]))[0], top = Number(v?.version ?? 0);
    const rows = await db.query<Row>(SINCE, [id, since, top]);
    const last = Number(rows.at(-1)?.version ?? top);
    const more = rows.length > 0 && (await db.query('SELECT 1 FROM items WHERE space_id = $1 AND version > $2 AND version <= $3 LIMIT 1', [id, last, top])).length > 0;
    return { version: more ? last : top, more, keyVersion: v?.key_version ?? 1, items: rows.map(item) };
  });

  /* Änderungen schreiben. baseVersion = Version, die das Gerät zuletzt kannte (0 = neu).
     Hat jemand anderes inzwischen geändert, wird diese Änderung als Konflikt zurückgegeben und NICHT überschrieben.
     Auch Löschungen tragen verschlüsselten Inhalt: so kann der Server keine Löschung erfinden. */
  const PushBody = z.object({ keyVersion: KV, changes: z.array(z.object({ id: ID, baseVersion: z.number().int().min(0), ct: B64.min(1), deleted: z.boolean().default(false) })).min(1).max(500) });
  app.post('/api/spaces/:id/items', BIG, async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params), me = uid(req);
    const b = PushBody.parse(req.body);
    const out = await db.tx(async (q): Promise<Out> => {
      const sp = await lockSpace(q, id), r = sp && await role(id, me, q); // Recht erst nach der Sperre prüfen: ein gerade entferntes Mitglied kommt nicht mehr durch
      if (!sp || !r) return no(404, 'not_found');
      if (r === 'viewer') return no(403, 'read_only');
      if (sp.key_version !== b.keyVersion) return { code: 409, body: { error: 'key_outdated', keyVersion: sp.key_version } };
      const used = sp.used_bytes == null || sp.used_items == null ? (await q.query<{ b: string; n: string }>('SELECT COALESCE(sum(length(ct)),0) AS b, count(*) AS n FROM items WHERE space_id = $1', [id]))[0]! : { b: sp.used_bytes, n: sp.used_items };
      let bytes = Number(used.b), count = Number(used.n), grown = false;
      const accepted: { id: string; version: number }[] = [], conflicts: { id: string; version: number }[] = [];
      let version = Number(sp.version);
      for (const c of b.changes) {
        const cur = (await q.query<{ version: string; len: number }>('SELECT version, length(ct) AS len FROM items WHERE space_id = $1 AND id = $2', [id, c.id]))[0];
        const curV = cur ? Number(cur.version) : 0;
        if (curV !== c.baseVersion) { conflicts.push({ id: c.id, version: curV }); continue; }
        version += 1;
        const d = c.ct.length - (cur?.len ?? 0); bytes += d; if (!cur) count++;
        if (!c.deleted && (d > 0 || !cur)) grown = true;
        await q.query(`INSERT INTO items (space_id,id,version,ct,deleted,updated_by,updated_at,key_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
          ON CONFLICT (space_id,id) DO UPDATE SET version = EXCLUDED.version, ct = EXCLUDED.ct, deleted = EXCLUDED.deleted, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at, key_version = EXCLUDED.key_version`,
          [id, c.id, version, c.ct, c.deleted, me, now(), b.keyVersion]);
        accepted.push({ id: c.id, version });
      }
      if (grown) { // Löschen und Kürzen geht immer, auch wenn alles voll ist
        const other = Number((await q.query<{ b: string }>('SELECT COALESCE(sum(used_bytes),0) AS b FROM spaces WHERE owner_id = $1 AND id <> $2', [sp.owner_id, id]))[0]!.b);
        if (count > lim.itemsPerSpace || bytes + other > lim.bytesPerUser) throw new Full();
      }
      await q.query('UPDATE spaces SET version = $2, used_bytes = $3, used_items = $4 WHERE id = $1', [id, version, bytes, count]);
      return { code: 200, body: { version, accepted, conflicts } };
    }).catch((e) => { if (e instanceof Full) return no(413, 'quota_storage'); throw e; }); // alles zurückgerollt
    if (out.code === 200 && (out.body as { accepted: unknown[] }).accepted.length) await notify(id, (out.body as { version: number }).version);
    return reply.code(out.code).send(out.body);
  });

  app.get('/api/config', async () => ({ providers: opts.providers ?? {} }));

  /* Anrufe: Verbindungsdaten für WebRTC. TURN-Zugang ist kurzlebig und an den Nutzer gebunden. */
  app.get('/api/call/ice', async (req) => {
    const s = { userId: uid(req) };
    const ice = opts.ice ?? {}, out: { urls: string[]; username?: string; credential?: string }[] = [];
    if (ice.stun?.length) out.push({ urls: ice.stun });
    if (ice.turn?.length && ice.turnSecret) {
      const username = Math.floor(now() / 1000 + (ice.ttlSeconds ?? 3600)) + ':' + s.userId;
      out.push({ urls: ice.turn, username, credential: createHmac('sha1', ice.turnSecret).update(username).digest('base64') });
    }
    return { iceServers: out };
  });

  /* Echtzeit-Kanal: meldet nur „Fläche x hat sich geändert“, nie Inhalte.
     Außerdem Anruf-Signale: Ende-zu-Ende verschlüsselt mit dem Schlüssel der Fläche. Der Server sieht nur
     „Nutzer A schickt Nutzer B in Fläche X ein Signal“ und leitet es nur zwischen Mitgliedern derselben Fläche weiter. */
  const pending = new Map<string, number>();
  app.get('/api/ws', { websocket: true, ...PUBLIC }, (ws, req) => {
    const sock = ws as unknown as Sock, net = network(req.ip);
    /* Anmeldung in der ersten Nachricht: {type:'auth', token}. In der Adresse stünde das Geheimnis in Protokollen und im Verlauf. */
    if ((pending.get(net) ?? 0) >= 30) { sock.close(4429, 'too_many'); return; }
    pending.set(net, (pending.get(net) ?? 0) + 1);
    let waiting = true;
    const settled = () => { if (!waiting) return; waiting = false; clearTimeout(timer); const n = pending.get(net)! - 1; if (n) pending.set(net, n); else pending.delete(net); };
    const timer = setTimeout(() => sock.close(4401, 'auth_timeout'), 5000);
    let me: (Conn & { userId: string }) | null = null, closed = false, budget = 200, last = now(), queue: Promise<void> = Promise.resolve();
    ws.on('close', () => { closed = true; settled(); if (me) { const set = sockets.get(me.userId); set?.delete(me); if (!set?.size) sockets.delete(me.userId); } });
    ws.on('pong', () => { if (me) me.alive = true; });
    ws.on('error', () => sock.terminate());
    ws.on('message', (raw: unknown) => {
      const t = now(); budget = Math.min(200, budget + ((t - last) / 1000) * 40); last = t;
      if (budget < 1) return; budget--;
      queue = queue.then(() => handle(String(raw))).catch((e) => { app.log.error(e); sock.close(1011, 'server_error'); }); // Reihenfolge bleibt erhalten
    });
    async function handle(raw: string) {
      if (closed) return;
      let m: { type?: unknown; token?: unknown; space?: unknown; to?: unknown; ct?: unknown };
      try { m = JSON.parse(raw); } catch { m = {}; }
      if (!me) {
        const s = m?.type === 'auth' && typeof m.token === 'string' ? await sessionOf(m.token) : null;
        settled();
        if (closed) return;
        if (!s) { sock.close(4401, 'no_session'); return; }
        const set = sockets.get(s.userId) ?? new Set<Conn>();
        if (set.size >= lim.socketsPerUser) { sock.close(4429, 'too_many'); return; }
        me = { sock, session: s.hash, expires: s.expires, alive: true, userId: s.userId };
        set.add(me); sockets.set(s.userId, set);
        sock.send(JSON.stringify({ type: 'hello', userId: s.userId }));
        return;
      }
      if (m?.type !== 'signal' || typeof m.space !== 'string' || typeof m.to !== 'string' || typeof m.ct !== 'string') return;
      if (m.space.length > 64 || m.to.length > 64 || m.ct.length > 65536 || m.to === me.userId) return;
      const rows = await db.query<{ user_id: string }>("SELECT user_id FROM members WHERE space_id = $1 AND user_id IN ($2, $3) AND status = 'active'", [m.space, me.userId, m.to]);
      if (rows.length === 2) tell(m.to, { type: 'signal', space: m.space, from: me.userId, ct: m.ct });
    }
  });

  await rooms(app, { session: sessionOf, ice: opts.ice, now });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof z.ZodError) return reply.code(400).send({ error: 'bad_request', issues: err.issues.slice(0, 5).map((i) => i.path.join('.') + ': ' + i.message) });
    const code = (err as { statusCode?: number }).statusCode ?? 500;
    if (code >= 500) app.log.error(err);
    return reply.code(code).send({ error: code === 503 ? 'busy' : code >= 500 ? 'server_error' : (err instanceof Error ? err.message : 'error') });
  });

  return app;
}
