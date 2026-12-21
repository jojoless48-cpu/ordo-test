/* ORDO Server: Konten (Zero-Knowledge), Flächen mit Mitgliedern, verschlüsselte Objekte, Echtzeit-Benachrichtigung.
   Grundsatz: Der Server sieht nie Klartext und nie einen Schlüssel. Er prüft nur, WER etwas lesen/schreiben darf. */
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import websocket from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import type { Db } from './db.js';

const scrypt = promisify(scryptCb) as (pw: Buffer, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const SESSION_DAYS = 30;
const B64 = z.string().max(200_000).regex(/^[A-Za-z0-9+/=_-]*$/);
const ID = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const EMAIL = z.string().trim().toLowerCase().email().max(254);

/* Anruf-Netz: STUN für direkte Verbindungen, optional eigener TURN-Server (coturn, „use-auth-secret“), der nur verschlüsselte Pakete weiterreicht */
export interface IceOptions { stun?: string[]; turn?: string[]; turnSecret?: string; ttlSeconds?: number }
/* Verbindungen zu Anbietern: nur öffentliche Kennungen. Die Anmeldung beim Anbieter läuft direkt im Browser (PKCE),
   Zugangsschlüssel des Anbieters erreichen den ORDO-Server nie unverschlüsselt. */
export interface ProviderOptions { microsoft?: { clientId: string; authority?: string; api?: string }; google?: { clientId: string; auth?: string; people?: string; calendar?: string; userinfo?: string } }
export interface AppOptions { db: Db; serverSecret: string; logger?: boolean; now?: () => number; ice?: IceOptions; providers?: ProviderOptions }

type Sock = { send: (s: string) => void; readyState: number };

export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const { db, serverSecret } = opts;
  const now = opts.now ?? Date.now;
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 4 * 1024 * 1024 });
  await app.register(websocket);
  /* Web-App ausliefern (gebaut mit npm run build:web), mit strengen Sicherheits-Headern */
  const pub = fileURLToPath(new URL('../../web/public', import.meta.url));
  if (existsSync(pub)) await app.register(fastifyStatic, { root: pub, index: ['index.html'] });
  app.addHook('onSend', async (_req, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('x-frame-options', 'DENY');
    reply.header('permissions-policy', 'camera=(self), microphone=(self), geolocation=()');
  });

  /* ---------- Hilfen ---------- */
  const sha = (s: string) => createHash('sha256').update(s).digest('hex');
  const newId = () => randomBytes(16).toString('base64url');
  async function hashAuth(authKey: string, salt?: Buffer): Promise<string> {
    const s = salt ?? randomBytes(16);
    const h = await scrypt(Buffer.from(authKey, 'base64'), s, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    return `${s.toString('base64')}:${h.toString('base64')}`;
  }
  async function checkAuth(authKey: string, stored: string): Promise<boolean> {
    const [s, h] = stored.split(':');
    if (!s || !h) return false;
    const again = (await hashAuth(authKey, Buffer.from(s, 'base64'))).split(':')[1] ?? '';
    const a = Buffer.from(again, 'base64'), b = Buffer.from(h, 'base64');
    return a.length === b.length && timingSafeEqual(a, b);
  }
  /* Unbekannte E-Mails bekommen ein stabiles Schein-Salz, damit man nicht herausfinden kann, wer ein Konto hat. */
  function fakeKdf(email: string) {
    return { alg: 'argon2id', salt: createHmac('sha256', serverSecret).update('kdf:' + email).digest('base64').slice(0, 24), m: 65536, t: 3, p: 1 };
  }

  /* Einfache Bremse gegen Passwort-Raten: höchstens 10 Fehlversuche pro E-Mail in 15 Minuten. */
  const fails = new Map<string, number[]>();
  const tooMany = (k: string) => (fails.get(k) ?? []).filter((t) => t > now() - 15 * 60_000).length >= 10;
  const fail = (k: string) => fails.set(k, [...(fails.get(k) ?? []).filter((t) => t > now() - 15 * 60_000), now()]);

  async function session(req: FastifyRequest): Promise<{ userId: string } | null> {
    const h = req.headers.authorization;
    const tok = h?.startsWith('Bearer ') ? h.slice(7) : (req.query as Record<string, string> | undefined)?.token;
    if (!tok || tok.length > 200) return null;
    const rows = await db.query<{ user_id: string; expires_at: string }>('SELECT user_id, expires_at FROM sessions WHERE token_hash = $1', [sha(tok)]);
    const r = rows[0];
    if (!r || Number(r.expires_at) < now()) return null;
    return { userId: r.user_id };
  }
  async function newSession(userId: string, device: string) {
    const token = randomBytes(32).toString('base64url');
    await db.query('INSERT INTO sessions (token_hash, user_id, device, created_at, expires_at) VALUES ($1,$2,$3,$4,$5)', [sha(token), userId, device.slice(0, 80), now(), now() + SESSION_DAYS * 864e5]);
    return token;
  }
  async function role(spaceId: string, userId: string): Promise<string | null> {
    const r = await db.query<{ role: string }>('SELECT role FROM members WHERE space_id = $1 AND user_id = $2', [spaceId, userId]);
    return r[0]?.role ?? null;
  }

  /* ---------- Echtzeit: wer ist mit welcher Fläche verbunden ---------- */
  const sockets = new Map<string, Set<Sock>>(); // userId -> Sockets
  async function notify(spaceId: string, version: number, except?: Sock) {
    const users = await db.query<{ user_id: string }>('SELECT user_id FROM members WHERE space_id = $1', [spaceId]);
    const msg = JSON.stringify({ type: 'changed', space: spaceId, version });
    for (const u of users) for (const s of sockets.get(u.user_id) ?? []) if (s !== except && s.readyState === 1) s.send(msg);
  }

  /* ---------- Routen ---------- */
  app.get('/api/health', async () => ({ ok: true }));

  app.post('/api/auth/prelogin', async (req) => {
    const { email } = z.object({ email: EMAIL }).parse(req.body);
    const r = await db.query<{ kdf: string }>('SELECT kdf FROM users WHERE email = $1', [email]);
    return { kdf: r[0] ? JSON.parse(r[0].kdf) : fakeKdf(email) };
  });

  const RegisterBody = z.object({
    email: EMAIL,
    authKey: B64.min(40),
    kdf: z.object({ alg: z.literal('argon2id'), salt: B64.min(16), m: z.number().int().min(8192).max(1 << 20), t: z.number().int().min(1).max(10), p: z.number().int().min(1).max(4) }),
    nameCt: B64.max(4000), encDataKey: B64, publicKey: B64, encPrivKey: B64,
    personal: z.object({ id: ID, metaCt: B64, wrappedKey: B64 }),
    recovery: z.object({ authKey: B64.min(40), encDataKey: B64 }),
    device: z.string().max(80).default('Gerät'),
  });
  app.post('/api/auth/register', async (req, reply) => {
    const b = RegisterBody.parse(req.body);
    const exists = await db.query('SELECT 1 FROM users WHERE email = $1', [b.email]);
    if (exists.length) return reply.code(409).send({ error: 'email_taken' });
    const id = newId();
    await db.tx(async (q) => {
      await q.query('INSERT INTO users (id,email,name_ct,auth_hash,kdf,enc_data_key,public_key,enc_priv_key,created_at,rec_hash,enc_data_key_rec) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [id, b.email, b.nameCt, await hashAuth(b.authKey), JSON.stringify(b.kdf), b.encDataKey, b.publicKey, b.encPrivKey, now(), await hashAuth(b.recovery.authKey), b.recovery.encDataKey]);
      await q.query("INSERT INTO spaces (id,kind,owner_id,meta_ct,created_at) VALUES ($1,'personal',$2,$3,$4)", [b.personal.id, id, b.personal.metaCt, now()]);
      await q.query("INSERT INTO members (space_id,user_id,role,wrapped_key,added_at) VALUES ($1,$2,'owner',$3,$4)", [b.personal.id, id, b.personal.wrappedKey, now()]);
    });
    return { token: await newSession(id, b.device), userId: id };
  });

  app.post('/api/auth/login', async (req, reply) => {
    const b = z.object({ email: EMAIL, authKey: B64.min(40), device: z.string().max(80).default('Gerät') }).parse(req.body);
    if (tooMany(b.email)) return reply.code(429).send({ error: 'too_many_attempts' });
    const r = (await db.query<{ id: string; auth_hash: string; enc_data_key: string; public_key: string; enc_priv_key: string; name_ct: string }>(
      'SELECT id, auth_hash, enc_data_key, public_key, enc_priv_key, name_ct FROM users WHERE email = $1', [b.email]))[0];
    if (!r || !(await checkAuth(b.authKey, r.auth_hash))) { fail(b.email); return reply.code(401).send({ error: 'wrong_login' }); }
    fails.delete(b.email);
    return { token: await newSession(r.id, b.device), userId: r.id, keys: { encDataKey: r.enc_data_key, publicKey: r.public_key, encPrivKey: r.enc_priv_key, nameCt: r.name_ct } };
  });

  /* Passwort vergessen: Wer den Wiederherstellungsschlüssel hat, setzt ein neues Passwort. Alle Sitzungen enden. */
  const KdfZ = z.object({ alg: z.literal('argon2id'), salt: B64.min(16), m: z.number().int().min(8192).max(1 << 20), t: z.number().int().min(1).max(10), p: z.number().int().min(1).max(4) });
  app.post('/api/auth/recover/start', async (req, reply) => {
    const b = z.object({ email: EMAIL, recAuthKey: B64.min(40) }).parse(req.body);
    if (tooMany('rec:' + b.email)) return reply.code(429).send({ error: 'too_many_attempts' });
    const r = (await db.query<{ rec_hash: string | null; enc_data_key_rec: string | null }>('SELECT rec_hash, enc_data_key_rec FROM users WHERE email = $1', [b.email]))[0];
    if (!r?.rec_hash || !(await checkAuth(b.recAuthKey, r.rec_hash))) { fail('rec:' + b.email); return reply.code(401).send({ error: 'wrong_recovery' }); }
    return { encDataKeyRec: r.enc_data_key_rec };
  });
  app.post('/api/auth/recover/finish', async (req, reply) => {
    const b = z.object({ email: EMAIL, recAuthKey: B64.min(40), authKey: B64.min(40), kdf: KdfZ, encDataKey: B64, device: z.string().max(80).default('Gerät') }).parse(req.body);
    if (tooMany('rec:' + b.email)) return reply.code(429).send({ error: 'too_many_attempts' });
    const r = (await db.query<{ id: string; rec_hash: string | null }>('SELECT id, rec_hash FROM users WHERE email = $1', [b.email]))[0];
    if (!r?.rec_hash || !(await checkAuth(b.recAuthKey, r.rec_hash))) { fail('rec:' + b.email); return reply.code(401).send({ error: 'wrong_recovery' }); }
    await db.query('UPDATE users SET auth_hash = $2, kdf = $3, enc_data_key = $4 WHERE id = $1', [r.id, await hashAuth(b.authKey), JSON.stringify(b.kdf), b.encDataKey]);
    await db.query('DELETE FROM sessions WHERE user_id = $1', [r.id]);
    fails.delete(b.email); fails.delete('rec:' + b.email);
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req) => {
    const h = req.headers.authorization;
    if (h?.startsWith('Bearer ')) await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha(h.slice(7))]);
    return { ok: true };
  });

  /* Ab hier nur mit Sitzung */
  app.addHook('preHandler', async (req, reply) => {
    const url = req.url.split('?')[0] ?? '';
    if (!url.startsWith('/api/') || url.startsWith('/api/auth/') || url === '/api/health') return;
    const s = await session(req);
    if (!s) return reply.code(401).send({ error: 'no_session' });
    (req as FastifyRequest & { userId: string }).userId = s.userId;
  });
  const uid = (req: FastifyRequest) => (req as FastifyRequest & { userId: string }).userId;

  app.get('/api/me', async (req) => {
    const r = (await db.query<{ email: string; name_ct: string; public_key: string }>('SELECT email, name_ct, public_key FROM users WHERE id = $1', [uid(req)]))[0];
    return { userId: uid(req), email: r?.email, nameCt: r?.name_ct, publicKey: r?.public_key };
  });

  /* Passwort ändern: altes bestätigen; der Datenschlüssel bleibt gleich, nur neu verpackt. Andere Sitzungen enden. */
  app.post('/api/account/password', async (req, reply) => {
    const b = z.object({ oldAuthKey: B64.min(40), authKey: B64.min(40), kdf: KdfZ, encDataKey: B64 }).parse(req.body);
    const r = (await db.query<{ auth_hash: string }>('SELECT auth_hash FROM users WHERE id = $1', [uid(req)]))[0];
    if (!r || !(await checkAuth(b.oldAuthKey, r.auth_hash))) return reply.code(401).send({ error: 'wrong_login' });
    await db.query('UPDATE users SET auth_hash = $2, kdf = $3, enc_data_key = $4 WHERE id = $1', [uid(req), await hashAuth(b.authKey), JSON.stringify(b.kdf), b.encDataKey]);
    const tok = (req.headers.authorization ?? '').slice(7);
    await db.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [uid(req), sha(tok)]);
    return { ok: true };
  });
  app.get('/api/account/kdf', async (req) => {
    const r = (await db.query<{ kdf: string; enc_data_key: string }>('SELECT kdf, enc_data_key FROM users WHERE id = $1', [uid(req)]))[0];
    return { kdf: r ? JSON.parse(r.kdf) : null, encDataKey: r?.enc_data_key ?? null };
  });

  /* Öffentlichen Schlüssel eines Kontakts holen, um ihm eine Fläche zu verschlüsseln */
  app.get('/api/users/key', async (req, reply) => {
    const { email } = z.object({ email: EMAIL }).parse(req.query);
    const r = (await db.query<{ id: string; public_key: string }>('SELECT id, public_key FROM users WHERE email = $1', [email]))[0];
    if (!r) return reply.code(404).send({ error: 'not_found' });
    return { userId: r.id, publicKey: r.public_key };
  });

  app.get('/api/spaces', async (req) => {
    const rows = await db.query<{ id: string; kind: string; owner_id: string; meta_ct: string; version: string; role: string; wrapped_key: string }>(
      'SELECT s.id, s.kind, s.owner_id, s.meta_ct, s.version, m.role, m.wrapped_key FROM spaces s JOIN members m ON m.space_id = s.id WHERE m.user_id = $1 ORDER BY s.created_at', [uid(req)]);
    return { spaces: rows.map((r) => ({ id: r.id, kind: r.kind, ownerId: r.owner_id, metaCt: r.meta_ct, version: Number(r.version), role: r.role, wrappedKey: r.wrapped_key })) };
  });

  app.post('/api/spaces', async (req) => {
    const b = z.object({ id: ID, metaCt: B64, wrappedKey: B64 }).parse(req.body);
    await db.tx(async (q) => {
      await q.query("INSERT INTO spaces (id,kind,owner_id,meta_ct,created_at) VALUES ($1,'team',$2,$3,$4)", [b.id, uid(req), b.metaCt, now()]);
      await q.query("INSERT INTO members (space_id,user_id,role,wrapped_key,added_at) VALUES ($1,$2,'owner',$3,$4)", [b.id, uid(req), b.wrappedKey, now()]);
    });
    return { ok: true };
  });

  app.get('/api/spaces/:id/members', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params);
    if (!(await role(id, uid(req)))) return reply.code(404).send({ error: 'not_found' });
    const rows = await db.query<{ user_id: string; role: string; email: string; public_key: string }>(
      'SELECT m.user_id, m.role, u.email, u.public_key FROM members m JOIN users u ON u.id = m.user_id WHERE m.space_id = $1 ORDER BY m.added_at', [id]);
    return { members: rows.map((r) => ({ userId: r.user_id, role: r.role, email: r.email, publicKey: r.public_key })) };
  });

  /* Mitglied hinzufügen: der Einladende hat den Flächenschlüssel bereits für das neue Mitglied verschlüsselt. */
  app.post('/api/spaces/:id/members', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params);
    const b = z.object({ userId: ID, role: z.enum(['editor', 'viewer']), wrappedKey: B64 }).parse(req.body);
    if ((await role(id, uid(req))) !== 'owner') return reply.code(403).send({ error: 'only_owner' });
    const sp = (await db.query<{ kind: string }>('SELECT kind FROM spaces WHERE id = $1', [id]))[0];
    if (sp?.kind !== 'team') return reply.code(400).send({ error: 'personal_space' });
    await db.query('INSERT INTO members (space_id,user_id,role,wrapped_key,added_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (space_id,user_id) DO UPDATE SET role = EXCLUDED.role, wrapped_key = EXCLUDED.wrapped_key',
      [id, b.userId, b.role, b.wrappedKey, now()]);
    for (const s of sockets.get(b.userId) ?? []) if (s.readyState === 1) s.send(JSON.stringify({ type: 'spaces' }));
    return { ok: true };
  });

  app.delete('/api/spaces/:id/members/:userId', async (req, reply) => {
    const { id, userId } = z.object({ id: ID, userId: ID }).parse(req.params);
    const me = uid(req);
    if (userId !== me && (await role(id, me)) !== 'owner') return reply.code(403).send({ error: 'only_owner' });
    if ((await role(id, userId)) === 'owner') return reply.code(400).send({ error: 'owner_stays' });
    await db.query('DELETE FROM members WHERE space_id = $1 AND user_id = $2', [id, userId]);
    for (const s of sockets.get(userId) ?? []) if (s.readyState === 1) s.send(JSON.stringify({ type: 'spaces' }));
    return { ok: true };
  });

  /* Änderungen seit Version x holen */
  app.get('/api/spaces/:id/items', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params);
    const { since } = z.object({ since: z.coerce.number().int().min(0).default(0) }).parse(req.query);
    if (!(await role(id, uid(req)))) return reply.code(404).send({ error: 'not_found' });
    const rows = await db.query<{ id: string; version: string; ct: string; deleted: boolean; updated_by: string; updated_at: string }>(
      'SELECT id, version, ct, deleted, updated_by, updated_at FROM items WHERE space_id = $1 AND version > $2 ORDER BY version LIMIT 5000', [id, since]);
    const v = (await db.query<{ version: string }>('SELECT version FROM spaces WHERE id = $1', [id]))[0];
    return { version: Number(v?.version ?? 0), items: rows.map((r) => ({ id: r.id, version: Number(r.version), ct: r.ct, deleted: r.deleted, updatedBy: r.updated_by, updatedAt: Number(r.updated_at) })) };
  });

  /* Änderungen schreiben. baseVersion = Version, die das Gerät zuletzt kannte (0 = neu).
     Hat jemand anderes inzwischen geändert, wird diese Änderung als Konflikt zurückgegeben und NICHT überschrieben. */
  const PushBody = z.object({ changes: z.array(z.object({ id: ID, baseVersion: z.number().int().min(0), ct: B64, deleted: z.boolean().default(false) })).min(1).max(500) });
  app.post('/api/spaces/:id/items', async (req, reply) => {
    const { id } = z.object({ id: ID }).parse(req.params);
    const b = PushBody.parse(req.body);
    const r = await role(id, uid(req));
    if (!r) return reply.code(404).send({ error: 'not_found' });
    if (r === 'viewer') return reply.code(403).send({ error: 'read_only' });
    const out = await db.tx(async (q) => {
      const accepted: { id: string; version: number }[] = [], conflicts: { id: string; version: number }[] = [];
      let version = Number((await q.query<{ version: string }>('SELECT version FROM spaces WHERE id = $1 FOR UPDATE', [id]))[0]?.version ?? 0);
      for (const c of b.changes) {
        const cur = (await q.query<{ version: string }>('SELECT version FROM items WHERE space_id = $1 AND id = $2', [id, c.id]))[0];
        const curV = cur ? Number(cur.version) : 0;
        if (curV !== c.baseVersion) { conflicts.push({ id: c.id, version: curV }); continue; }
        version += 1;
        await q.query(`INSERT INTO items (space_id,id,version,ct,deleted,updated_by,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
          ON CONFLICT (space_id,id) DO UPDATE SET version = EXCLUDED.version, ct = EXCLUDED.ct, deleted = EXCLUDED.deleted, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
          [id, c.id, version, c.deleted ? '' : c.ct, c.deleted, uid(req), now()]);
        accepted.push({ id: c.id, version });
      }
      await q.query('UPDATE spaces SET version = $2 WHERE id = $1', [id, version]);
      return { version, accepted, conflicts };
    });
    if (out.accepted.length) await notify(id, out.version);
    return out;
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
  app.get('/api/ws', { websocket: true }, async (sock, req) => {
    const s = await session(req);
    if (!s) { sock.close(4401, 'no_session'); return; }
    const set = sockets.get(s.userId) ?? new Set<Sock>();
    set.add(sock as unknown as Sock); sockets.set(s.userId, set);
    sock.on('close', () => { set.delete(sock as unknown as Sock); if (!set.size) sockets.delete(s.userId); });
    let budget = 200, last = now();
    sock.on('message', async (raw: unknown) => {
      const t = now(); budget = Math.min(200, budget + ((t - last) / 1000) * 40); last = t;
      if (budget < 1) return; budget--;
      let m: { type?: unknown; space?: unknown; to?: unknown; ct?: unknown };
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m.type !== 'signal' || typeof m.space !== 'string' || typeof m.to !== 'string' || typeof m.ct !== 'string') return;
      if (m.space.length > 64 || m.to.length > 64 || m.ct.length > 65536 || m.to === s.userId) return;
      const rows = await db.query<{ user_id: string }>('SELECT user_id FROM members WHERE space_id = $1 AND user_id IN ($2, $3)', [m.space, s.userId, m.to]);
      if (rows.length !== 2) return;
      const msg = JSON.stringify({ type: 'signal', space: m.space, from: s.userId, ct: m.ct });
      for (const r of sockets.get(m.to) ?? []) if (r.readyState === 1) r.send(msg);
    });
    sock.send(JSON.stringify({ type: 'hello', userId: s.userId }));
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof z.ZodError) return reply.code(400).send({ error: 'bad_request', issues: err.issues.slice(0, 5).map((i) => i.path.join('.') + ': ' + i.message) });
    const code = (err as { statusCode?: number }).statusCode ?? 500;
    if (code >= 500) app.log.error(err);
    return reply.code(code).send({ error: code >= 500 ? 'server_error' : (err instanceof Error ? err.message : 'error') });
  });

  return app;
}
