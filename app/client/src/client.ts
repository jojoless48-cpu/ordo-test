/* ORDO Client: Anmeldung, Flächen, verschlüsselte Objekte, Echtzeit-Sync.
   Läuft im Browser, in der App und in Node. Alles wird VOR dem Senden verschlüsselt. */
import * as C from './crypto.js';

export interface Space { id: string; kind: 'personal' | 'team'; role: 'owner' | 'editor' | 'viewer'; name: string; version: number; key: CryptoKey; raw: Uint8Array }
export interface Item<T = unknown> { id: string; version: number; deleted: boolean; data: T | null; updatedBy: string; updatedAt: number }
export interface PushResult { version: number; accepted: { id: string; version: number }[]; conflicts: { id: string; version: number }[] }
export class OrdoError extends Error { constructor(public status: number, public code: string) { super(code); } }

type WS = { onmessage: ((e: { data: unknown }) => void) | null; onclose: (() => void) | null; close: () => void; send?: (s: string) => void; readyState?: number };

export class OrdoClient {
  token: string | null = null;
  userId: string | null = null;
  private dataKey: CryptoKey | null = null;
  private privateKey: CryptoKey | null = null;
  publicKey: string | null = null;
  name = '';
  email = '';
  private spaces = new Map<string, Space>();

  constructor(private base: string, private opts: { kdf?: Partial<C.Kdf>; device?: string; WebSocket?: new (url: string) => WS } = {}) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.base + path, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await res.json().catch(() => ({})) as { error?: string };
    if (!res.ok) throw new OrdoError(res.status, j.error ?? 'error');
    return j as T;
  }

  /* ---------- Konto ---------- */
  /* Gibt den Wiederherstellungsschlüssel zurück: einmal anzeigen, der Nutzer muss ihn aufschreiben. */
  async register(email: string, password: string, name: string): Promise<{ recoveryKey: string }> {
    if (password.length < 10) throw new OrdoError(400, 'password_too_short');
    const recoveryKey = C.newRecoveryKey();
    const rec = await C.deriveFromRecovery(recoveryKey);
    const kdf = C.newKdf(this.opts.kdf);
    const { authKey, masterKey } = await C.deriveFromPassword(password, kdf);
    const dataRaw = C.newAesRaw(), dataKey = await C.importAes(dataRaw);
    const kp = await C.newKeyPair();
    const personalId = C.randomId(), personalRaw = C.newAesRaw(), personalKey = await C.importAes(personalRaw);
    const r = await this.call<{ token: string; userId: string }>('POST', '/api/auth/register', {
      email, authKey, kdf,
      nameCt: await C.sealJson(dataKey, name, 'name'),
      encDataKey: await C.seal(masterKey, dataRaw, 'datakey'),
      publicKey: kp.publicKey,
      encPrivKey: await C.seal(dataKey, kp.privatePkcs8, 'privkey'),
      personal: { id: personalId, metaCt: await C.sealJson(personalKey, { name: 'Meine Fläche' }, 'meta:' + personalId), wrappedKey: await C.wrapSpaceKey(personalRaw, kp.publicKey, personalId) },
      recovery: { authKey: rec.authKey, encDataKey: await C.seal(rec.wrapKey, dataRaw, 'datakey-rec') },
      device: this.opts.device ?? 'Gerät',
    });
    kp.privatePkcs8.fill(0); dataRaw.fill(0);
    this.token = r.token; this.userId = r.userId; this.dataKey = dataKey; this.privateKey = kp.privateKey; this.publicKey = kp.publicKey; this.name = name; this.email = email.trim().toLowerCase();
    return { recoveryKey };
  }

  /* Passwort vergessen: mit Wiederherstellungsschlüssel ein neues Passwort setzen, danach normal anmelden. */
  async recover(email: string, recoveryKey: string, newPassword: string): Promise<void> {
    if (newPassword.length < 10) throw new OrdoError(400, 'password_too_short');
    const rec = await C.deriveFromRecovery(recoveryKey);
    const st = await this.call<{ encDataKeyRec: string }>('POST', '/api/auth/recover/start', { email, recAuthKey: rec.authKey });
    const dataRaw = await C.open(rec.wrapKey, st.encDataKeyRec, 'datakey-rec');
    const kdf = C.newKdf(this.opts.kdf);
    const { authKey, masterKey } = await C.deriveFromPassword(newPassword, kdf);
    await this.call('POST', '/api/auth/recover/finish', { email, recAuthKey: rec.authKey, authKey, kdf, encDataKey: await C.seal(masterKey, dataRaw, 'datakey'), device: this.opts.device ?? 'Gerät' });
    dataRaw.fill(0);
    await this.login(email, newPassword);
  }

  /* Passwort ändern (angemeldet). Andere Geräte werden abgemeldet. */
  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    if (newPassword.length < 10) throw new OrdoError(400, 'password_too_short');
    const acc = await this.call<{ kdf: C.Kdf; encDataKey: string }>('GET', '/api/account/kdf');
    const old = await C.deriveFromPassword(oldPassword, acc.kdf);
    let dataRaw: Uint8Array;
    try { dataRaw = await C.open(old.masterKey, acc.encDataKey, 'datakey'); } catch { throw new OrdoError(401, 'wrong_login'); }
    const kdf = C.newKdf(this.opts.kdf);
    const fresh = await C.deriveFromPassword(newPassword, kdf);
    await this.call('POST', '/api/account/password', { oldAuthKey: old.authKey, authKey: fresh.authKey, kdf, encDataKey: await C.seal(fresh.masterKey, dataRaw, 'datakey') });
    dataRaw.fill(0);
  }

  /* Sitzung auf dem Gerät behalten: Schlüssel sind nicht exportierbar und werden als CryptoKey in IndexedDB abgelegt. */
  exportSession(): { token: string; userId: string; email: string; name: string; publicKey: string; dataKey: CryptoKey; privateKey: CryptoKey } {
    return { token: this.need(this.token), userId: this.need(this.userId), email: this.email, name: this.name, publicKey: this.need(this.publicKey), dataKey: this.need(this.dataKey), privateKey: this.need(this.privateKey) };
  }
  restoreSession(s: ReturnType<OrdoClient['exportSession']>): void {
    this.token = s.token; this.userId = s.userId; this.email = s.email; this.name = s.name; this.publicKey = s.publicKey; this.dataKey = s.dataKey; this.privateKey = s.privateKey;
  }

  async login(email: string, password: string): Promise<void> {
    const { kdf } = await this.call<{ kdf: C.Kdf }>('POST', '/api/auth/prelogin', { email });
    const { authKey, masterKey } = await C.deriveFromPassword(password, kdf);
    const r = await this.call<{ token: string; userId: string; keys: { encDataKey: string; publicKey: string; encPrivKey: string; nameCt: string } }>('POST', '/api/auth/login', { email, authKey, device: this.opts.device ?? 'Gerät' });
    const dataRaw = await C.open(masterKey, r.keys.encDataKey, 'datakey');
    this.dataKey = await C.importAes(dataRaw);
    const pk = await C.open(this.dataKey, r.keys.encPrivKey, 'privkey');
    this.privateKey = await C.importPrivate(pk); pk.fill(0); dataRaw.fill(0);
    this.publicKey = r.keys.publicKey; this.token = r.token; this.userId = r.userId; this.email = email.trim().toLowerCase();
    this.name = await C.openJson<string>(this.dataKey, r.keys.nameCt, 'name');
  }

  async logout(): Promise<void> {
    try { await this.call('POST', '/api/auth/logout'); } finally { this.token = null; this.dataKey = null; this.privateKey = null; this.spaces.clear(); this.ws?.close(); }
  }

  /* ---------- Flächen ---------- */
  async listSpaces(): Promise<Space[]> {
    const r = await this.call<{ spaces: { id: string; kind: Space['kind']; role: Space['role']; metaCt: string; version: number; wrappedKey: string }[] }>('GET', '/api/spaces');
    const out: Space[] = [];
    for (const s of r.spaces) {
      const { key, raw } = await C.unwrapSpaceKey(s.wrappedKey, this.need(this.privateKey), s.id);
      const meta = await C.openJson<{ name: string }>(key, s.metaCt, 'meta:' + s.id);
      const sp: Space = { id: s.id, kind: s.kind, role: s.role, name: meta.name, version: s.version, key, raw };
      this.spaces.set(s.id, sp); out.push(sp);
    }
    for (const id of [...this.spaces.keys()]) if (!r.spaces.some((s) => s.id === id)) this.spaces.delete(id);
    return out;
  }
  async personalSpace(): Promise<Space> { return (await this.listSpaces()).find((s) => s.kind === 'personal')!; }

  async createTeamSpace(name: string): Promise<Space> {
    const id = C.randomId(), raw = C.newAesRaw(), key = await C.importAes(raw);
    await this.call('POST', '/api/spaces', { id, metaCt: await C.sealJson(key, { name }, 'meta:' + id), wrappedKey: await C.wrapSpaceKey(raw, this.need(this.publicKey), id) });
    const sp: Space = { id, kind: 'team', role: 'owner', name, version: 0, key, raw };
    this.spaces.set(id, sp);
    return sp;
  }

  /* Einladen: öffentlichen Schlüssel holen, Fingerabdruck zurückgeben (zum Vergleichen), Flächenschlüssel verpacken */
  async invite(spaceId: string, email: string, role: 'editor' | 'viewer'): Promise<{ userId: string; fingerprint: string }> {
    const sp = await this.space(spaceId);
    const u = await this.call<{ userId: string; publicKey: string }>('GET', '/api/users/key?email=' + encodeURIComponent(email));
    await this.call('POST', `/api/spaces/${spaceId}/members`, { userId: u.userId, role, wrappedKey: await C.wrapSpaceKey(sp.raw, u.publicKey, spaceId) });
    return { userId: u.userId, fingerprint: await C.fingerprint(u.publicKey) };
  }
  async removeMember(spaceId: string, userId: string): Promise<void> { await this.call('DELETE', `/api/spaces/${spaceId}/members/${userId}`); }
  async members(spaceId: string) { return (await this.call<{ members: { userId: string; role: string; email: string; publicKey: string }[] }>('GET', `/api/spaces/${spaceId}/members`)).members; }
  async myFingerprint(): Promise<string> { return C.fingerprint(this.need(this.publicKey)); }

  /* ---------- Objekte ---------- */
  async push<T>(spaceId: string, changes: { id: string; baseVersion: number; data?: T; deleted?: boolean }[]): Promise<PushResult> {
    const sp = await this.space(spaceId);
    const enc = await Promise.all(changes.map(async (c) => ({ id: c.id, baseVersion: c.baseVersion, deleted: !!c.deleted, ct: c.deleted ? '' : await C.sealJson(sp.key, c.data, `item:${spaceId}:${c.id}`) })));
    return this.call<PushResult>('POST', `/api/spaces/${spaceId}/items`, { changes: enc });
  }
  async pull<T>(spaceId: string, since = 0): Promise<{ version: number; items: Item<T>[] }> {
    const sp = await this.space(spaceId);
    const r = await this.call<{ version: number; items: { id: string; version: number; ct: string; deleted: boolean; updatedBy: string; updatedAt: number }[] }>('GET', `/api/spaces/${spaceId}/items?since=${since}`);
    const items = await Promise.all(r.items.map(async (i) => ({ id: i.id, version: i.version, deleted: i.deleted, updatedBy: i.updatedBy, updatedAt: i.updatedAt, data: i.deleted ? null : await C.openJson<T>(sp.key, i.ct, `item:${spaceId}:${i.id}`) })));
    return { version: r.version, items };
  }

  /* ---------- Echtzeit ---------- */
  private ws: WS | null = null;
  connect(onEvent: (e: { type: string; space?: string; version?: number }) => void): () => void {
    const W = this.opts.WebSocket ?? (globalThis as unknown as { WebSocket: new (u: string) => WS }).WebSocket;
    const url = this.base.replace(/^http/, 'ws') + '/api/ws?token=' + encodeURIComponent(this.need(this.token));
    const ws = new W(url); this.ws = ws;
    ws.onmessage = (e) => { try { onEvent(JSON.parse(String(e.data))); } catch { /* ungültige Nachricht ignorieren */ } };
    return () => ws.close();
  }

  /* ---------- Anruf-Signale (Ende-zu-Ende verschlüsselt mit dem Flächen-Schlüssel) ---------- */
  private seenSignals = new Map<string, number>();
  async sendSignal(spaceId: string, to: string, data: unknown): Promise<void> {
    const sp = await this.space(spaceId), me = this.need(this.userId);
    const ct = await C.sealJson(sp.key, { d: data, t: Date.now(), n: C.randomId() }, 'signal:' + spaceId + ':' + me + ':' + to);
    if (!this.ws?.send || this.ws.readyState !== 1) throw new OrdoError(503, 'offline');
    this.ws.send(JSON.stringify({ type: 'signal', space: spaceId, to, ct }));
  }
  /* Entschlüsselt ein Signal. Wirft bei Manipulation, falschem Absender, alten oder doppelten Nachrichten. */
  async openSignal(e: { space: string; from: string; ct: string }): Promise<unknown> {
    const sp = await this.space(e.space), me = this.need(this.userId);
    const x = await C.openJson<{ d: unknown; t: number; n: string }>(sp.key, e.ct, 'signal:' + e.space + ':' + e.from + ':' + me);
    const age = Date.now() - x.t;
    if (age > 120_000 || age < -30_000) throw new OrdoError(400, 'signal_stale');
    if (this.seenSignals.has(x.n)) throw new OrdoError(400, 'signal_replay');
    this.seenSignals.set(x.n, x.t);
    if (this.seenSignals.size > 5000) for (const [n, t] of this.seenSignals) if (Date.now() - t > 120_000) this.seenSignals.delete(n);
    return x.d;
  }
  async iceServers(): Promise<{ urls: string[]; username?: string; credential?: string }[]> {
    return (await this.call<{ iceServers: { urls: string[]; username?: string; credential?: string }[] }>('GET', '/api/call/ice')).iceServers;
  }

  private async space(id: string): Promise<Space> {
    if (!this.spaces.has(id)) await this.listSpaces();
    const s = this.spaces.get(id);
    if (!s) throw new OrdoError(404, 'not_found');
    return s;
  }
  private need<T>(v: T | null): T { if (v == null) throw new OrdoError(401, 'not_logged_in'); return v; }
}

/* Lokaler Speicher für Sync: hält den zuletzt bekannten Stand pro Fläche, löst Konflikte nicht still auf. */
export class SpaceSync<T> {
  items = new Map<string, Item<T>>();
  version = 0;
  constructor(private c: OrdoClient, public spaceId: string) {}
  async pull(): Promise<Item<T>[]> {
    const r = await this.c.pull<T>(this.spaceId, this.version);
    for (const i of r.items) this.items.set(i.id, i);
    this.version = Math.max(this.version, r.version);
    return r.items;
  }
  /* Speichert eine Änderung. Bei Konflikt: neuesten Stand holen und `conflict` zurückgeben, nichts wird überschrieben. */
  async save(id: string, data: T): Promise<'ok' | 'conflict'> {
    const base = this.items.get(id)?.version ?? 0;
    const r = await this.c.push<T>(this.spaceId, [{ id, baseVersion: base, data }]);
    if (r.conflicts.length) { await this.pull(); return 'conflict'; }
    const a = r.accepted[0]!;
    this.items.set(id, { id, version: a.version, deleted: false, data, updatedBy: this.c.userId!, updatedAt: Date.now() });
    return 'ok';
  }
  async remove(id: string): Promise<'ok' | 'conflict'> {
    const base = this.items.get(id)?.version ?? 0;
    const r = await this.c.push<T>(this.spaceId, [{ id, baseVersion: base, deleted: true }]);
    if (r.conflicts.length) { await this.pull(); return 'conflict'; }
    this.items.set(id, { id, version: r.accepted[0]!.version, deleted: true, data: null, updatedBy: this.c.userId!, updatedAt: Date.now() });
    return 'ok';
  }
  list(): Item<T>[] { return [...this.items.values()].filter((i) => !i.deleted); }
}
