/* ORDO Client: Anmeldung, Flächen, verschlüsselte Objekte, Echtzeit-Sync.
   Läuft im Browser, in der App und in Node. Alles wird VOR dem Senden verschlüsselt. */
import * as C from './crypto.js';

export interface Space {
  id: string; kind: 'personal' | 'team'; role: 'owner' | 'editor' | 'viewer'; name: string; version: number; key: CryptoKey; raw: Uint8Array;
  /** zählt bei jedem Schlüsselwechsel hoch */
  keyVersion: number;
  /** nur Besitzer: jemand ist gegangen oder ein Wechsel wurde unterbrochen → resumeRekeys() */
  rekey?: 'needed' | 'unfinished';
}
export interface Item<T = unknown> { id: string; version: number; deleted: boolean; data: T | null; updatedBy: string; updatedAt: number }
export interface PushResult { version: number; accepted: { id: string; version: number }[]; conflicts: { id: string; version: number }[] }
/** Ein Objekt, das nicht übernommen wurde. unreadable: gefälscht oder kaputt · rollback: ältere Fassung, als dieses Gerät schon kannte · withheld: der Server liefert es nicht mehr */
export interface Damaged { id: string; version: number; reason: 'unreadable' | 'rollback' | 'withheld' }
export class OrdoError extends Error { constructor(public status: number, public code: string, public retryAfter?: number) { super(code); } }

/** new: zum ersten Mal gesehen · seen: derselbe Schlüssel wie früher · verified: Fingerabdruck verglichen · changed: ANDERER Schlüssel als früher */
export type Trust = 'new' | 'seen' | 'verified' | 'changed';
export interface Person { userId: string; email: string; publicKey: string }
/** Der Schlüssel einer bekannten Person ist plötzlich ein anderer: neues Konto – oder jemand schaltet sich dazwischen. Nie still weitermachen. */
export class KeyChangedError extends OrdoError { constructor(public person: Person, public fingerprint: string) { super(409, 'key_changed'); } }
interface SpacePin { kv: number; key: string; from: string; version: number; items: Record<string, [version: number, base: number]> }
/** Was dieses Gerät sich über Personen und Flächen gemerkt hat. Gehört in den verschlüsselten Speicher des Geräts. */
export interface TrustState { v: 1; people: (Person & { verified: boolean; since: number })[]; spaces: Record<string, SpacePin> }

type WS = { onopen?: (() => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: (() => void) | null; close: () => void; send?: (s: string) => void; readyState?: number };
interface WireSpace { id: string; kind: Space['kind']; role: Space['role']; metaCt: string; version: number; wrappedKey: string; keyVersion: number; prevCt: string | null; needsRekey: boolean; by: Person | null }
interface WireItem { id: string; version: number; ct: string; deleted: boolean; updatedBy: string; updatedAt: number; keyVersion: number }
/* Verschlüsselter Umschlag um jedes Objekt: b = Version, auf der die Änderung beruht (gegen untergeschobene alte Fassungen), x = gelöscht */
interface Envelope { b: number; d?: unknown; x?: 1 }
interface Held extends Space { from: string; keys: Map<number, Uint8Array>; members: Record<string, string> | null; wrapped: string }
const LEGACY = '?'; // Fläche von vor der Umstellung: Herkunft des Schlüssels unbekannt

export class OrdoClient {
  token: string | null = null;
  userId: string | null = null;
  private dataKey: CryptoKey | null = null;
  private privateKey: CryptoKey | null = null;
  publicKey: string | null = null;
  name = '';
  email = '';
  private spaces = new Map<string, Held>();
  private stale = false;
  private strict = false; // Konto kennt nur noch die neuen, fälschungssicheren Verpackungen
  private trust: TrustState = { v: 1, people: [], spaces: {} };
  /** Flächen, die sich nicht öffnen ließen, mit Grund (z. B. 'space_key_changed', 'rollback', 'key_changed') */
  readonly problems = new Map<string, OrdoError>();

  constructor(private base: string, private opts: { kdf?: Partial<C.Kdf>; device?: string; /** gemerkte Schlüssel haben sich geändert → exportTrust() verschlüsselt sichern */ onTrustChange?: () => void; WebSocket?: new (url: string) => WS } = {}) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.base + path, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await res.json().catch(() => ({})) as { error?: string; retryAfter?: number };
    if (!res.ok) throw new OrdoError(res.status, j.error ?? 'error', j.retryAfter);
    return j as T;
  }

  private newPassword(password: string, about: string[]) { const p = C.passwordProblem(password, about); if (p) throw new OrdoError(400, p); }
  private derive(password: string, kdf: C.Kdf) {
    try { C.checkKdf(kdf, this.opts.kdf); } catch { throw new OrdoError(502, 'weak_kdf'); } // Server verlangt zu schwache Werte: nicht anmelden
    return C.deriveFromPassword(password, kdf);
  }

  /* ---------- Konto ---------- */
  /* Gibt den Wiederherstellungsschlüssel zurück: einmal anzeigen, der Nutzer muss ihn aufschreiben. */
  async register(email: string, password: string, name: string): Promise<{ recoveryKey: string }> {
    this.newPassword(password, [email, name]);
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
      encPrivKey: await C.seal(dataKey, kp.privatePkcs8, 'privkey2'),
      personal: { id: personalId, metaCt: await C.sealJson(personalKey, { name: 'Meine Fläche' }, 'meta:' + personalId), wrappedKey: await C.wrapOwn(dataKey, { key: C.b64(personalRaw), members: {} }, 'personal', personalId, 1) },
      recovery: { authKey: rec.authKey, encDataKey: await C.seal(rec.wrapKey, dataRaw, 'datakey-rec') },
      device: this.opts.device ?? 'Gerät',
    });
    kp.privatePkcs8.fill(0); dataRaw.fill(0);
    this.forget(); this.strict = true;
    this.token = r.token; this.userId = r.userId; this.dataKey = dataKey; this.privateKey = kp.privateKey; this.publicKey = kp.publicKey; this.name = name; this.email = email.trim().toLowerCase();
    return { recoveryKey };
  }

  /* Passwort vergessen: mit Wiederherstellungsschlüssel ein neues Passwort setzen, danach normal anmelden. */
  async recover(email: string, recoveryKey: string, newPassword: string): Promise<void> {
    this.newPassword(newPassword, [email]);
    const rec = await C.deriveFromRecovery(recoveryKey);
    const st = await this.call<{ encDataKeyRec: string }>('POST', '/api/auth/recover/start', { email, recAuthKey: rec.authKey });
    const dataRaw = await C.open(rec.wrapKey, st.encDataKeyRec, 'datakey-rec');
    const kdf = C.newKdf(this.opts.kdf);
    const { authKey, masterKey } = await C.deriveFromPassword(newPassword, kdf);
    await this.call('POST', '/api/auth/recover/finish', { email, recAuthKey: rec.authKey, authKey, kdf, encDataKey: await C.seal(masterKey, dataRaw, 'datakey'), device: this.opts.device ?? 'Gerät' });
    dataRaw.fill(0);
    await this.login(email, newPassword);
  }

  /* Passwort ändern (angemeldet). Alle Sitzungen enden, dieses Gerät bekommt eine neue: danach exportSession() neu sichern. */
  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    this.newPassword(newPassword, [this.email, this.name]);
    const acc = await this.call<{ kdf: C.Kdf; encDataKey: string }>('GET', '/api/account/kdf');
    const old = await this.derive(oldPassword, acc.kdf);
    let dataRaw: Uint8Array;
    try { dataRaw = await C.open(old.masterKey, acc.encDataKey, 'datakey'); } catch { throw new OrdoError(401, 'wrong_login'); }
    const kdf = C.newKdf(this.opts.kdf);
    const fresh = await C.deriveFromPassword(newPassword, kdf);
    const r = await this.call<{ token: string }>('POST', '/api/account/password', { oldAuthKey: old.authKey, authKey: fresh.authKey, kdf, encDataKey: await C.seal(fresh.masterKey, dataRaw, 'datakey'), device: this.opts.device ?? 'Gerät' });
    this.token = r.token;
    dataRaw.fill(0);
  }

  /* Konto samt eigener Flächen endgültig löschen. Nutzen andere eine davon: Fehler 'owns_shared_spaces', bis deleteShared gesetzt ist. */
  async deleteAccount(password: string, o: { deleteShared?: boolean } = {}): Promise<void> {
    const { kdf } = await this.call<{ kdf: C.Kdf }>('GET', '/api/account/kdf'), { authKey } = await this.derive(password, kdf);
    await this.call('POST', '/api/account/delete', { authKey, deleteShared: !!o.deleteShared });
    this.clear();
  }
  /* Angemeldete Geräte ansehen und einzeln abmelden */
  async sessions() { return (await this.call<{ sessions: { id: string; device: string; createdAt: number; lastSeen: number; current: boolean }[] }>('GET', '/api/account/sessions')).sessions; }
  async endSession(id: string): Promise<void> { await this.call('DELETE', '/api/account/sessions/' + id); }

  /* Sitzung auf dem Gerät behalten: Schlüssel sind nicht exportierbar und werden als CryptoKey in IndexedDB abgelegt. */
  exportSession(): { token: string; userId: string; email: string; name: string; publicKey: string; dataKey: CryptoKey; privateKey: CryptoKey; strict?: boolean } {
    return { token: this.need(this.token), userId: this.need(this.userId), email: this.email, name: this.name, publicKey: this.need(this.publicKey), dataKey: this.need(this.dataKey), privateKey: this.need(this.privateKey), strict: this.strict };
  }
  restoreSession(s: ReturnType<OrdoClient['exportSession']>): void {
    this.token = s.token; this.userId = s.userId; this.email = s.email; this.name = s.name; this.publicKey = s.publicKey; this.dataKey = s.dataKey; this.privateKey = s.privateKey; this.strict = !!s.strict;
  }
  private forget() { this.spaces.clear(); this.problems.clear(); this.stale = false; this.trust = { v: 1, people: [], spaces: {} }; }
  private clear() { this.token = this.userId = this.publicKey = null; this.dataKey = this.privateKey = null; this.name = this.email = ''; this.strict = false; this.forget(); this.off?.(); }

  async login(email: string, password: string): Promise<void> {
    const { kdf } = await this.call<{ kdf: C.Kdf }>('POST', '/api/auth/prelogin', { email });
    const { authKey, masterKey } = await this.derive(password, kdf);
    const r = await this.call<{ token: string; userId: string; keys: { encDataKey: string; publicKey: string; encPrivKey: string; nameCt: string } }>('POST', '/api/auth/login', { email, authKey, device: this.opts.device ?? 'Gerät' });
    const dataRaw = await C.open(masterKey, r.keys.encDataKey, 'datakey');
    const dataKey = await C.importAes(dataRaw); dataRaw.fill(0);
    let pk: Uint8Array, strict = true;
    try { pk = await C.open(dataKey, r.keys.encPrivKey, 'privkey2'); } catch { pk = await C.open(dataKey, r.keys.encPrivKey, 'privkey'); strict = false; }
    const publicKey = await C.publicFromPrivate(pk), privateKey = await C.importPrivate(pk); pk.fill(0);
    if (publicKey !== r.keys.publicKey) throw new OrdoError(502, 'server_key_mismatch'); // der Server nennt einen fremden Schlüssel als meinen
    const name = await C.openJson<string>(dataKey, r.keys.nameCt, 'name');
    if (this.userId !== r.userId) { const t = this.trust, fresh = !this.userId; this.forget(); if (fresh) this.trust = t; } // anderes Konto: nichts vom vorigen behalten
    this.dataKey = dataKey; this.privateKey = privateKey; this.publicKey = publicKey; this.strict = strict;
    this.token = r.token; this.userId = r.userId; this.email = email.trim().toLowerCase(); this.name = name; this.stale = true;
  }

  async logout(): Promise<void> {
    try { await this.call('POST', '/api/auth/logout'); } finally { this.clear(); }
  }

  /* ---------- Vertrauen: einmal gesehene Schlüssel festhalten ---------- */
  exportTrust(): TrustState { return structuredClone(this.trust); }
  /** Vor dem ersten Abgleich aufrufen (nach login/restoreSession oder davor) */
  importTrust(t: TrustState): void { if (t?.v !== 1) throw new OrdoError(400, 'bad_trust'); this.trust = structuredClone(t); }
  private trustChanged() { this.opts.onTrustChange?.(); }
  /* Eine bekannte E-Mail mit anderem Konto oder Schlüssel – oder umgekehrt – ist immer eine Änderung */
  trustOf(p: Person): Trust {
    const hits = this.trust.people.filter((x) => x.userId === p.userId || x.email === p.email.toLowerCase());
    if (!hits.length) return 'new';
    const h = hits[0]!;
    if (hits.length > 1 || h.userId !== p.userId || h.email !== p.email.toLowerCase() || h.publicKey !== p.publicKey) return 'changed';
    return h.verified ? 'verified' : 'seen';
  }
  private async know(p: Person): Promise<Trust> {
    const t = this.trustOf(p);
    if (t === 'changed') throw new KeyChangedError({ ...p }, await C.fingerprint(p.publicKey));
    if (t === 'new') { this.trust.people.push({ userId: p.userId, email: p.email.toLowerCase(), publicKey: p.publicKey, verified: false, since: Date.now() }); this.trustChanged(); }
    return t;
  }
  /** Nach dem Vergleichen des Fingerabdrucks (persönlich oder am Telefon, nicht über ORDO). Wirft 'fingerprint_mismatch', wenn er nicht passt. */
  async markVerified(userId: string, fingerprint: string): Promise<void> {
    const p = this.trust.people.find((x) => x.userId === userId), norm = (s: string) => s.replace(/[^0-9a-f]/gi, '').toUpperCase();
    if (!p) throw new OrdoError(404, 'not_found');
    if (norm(await C.fingerprint(p.publicKey)) !== norm(fingerprint)) throw new OrdoError(409, 'fingerprint_mismatch');
    p.verified = true; this.trustChanged();
  }
  /** Nur nach ausdrücklicher Bestätigung: KeyChangedError.person übernehmen. Gilt danach als nicht verglichen. */
  acceptNewKey(p: Person): void {
    this.trust.people = this.trust.people.filter((x) => x.userId !== p.userId && x.email !== p.email.toLowerCase());
    this.trust.people.push({ userId: p.userId, email: p.email.toLowerCase(), publicKey: p.publicKey, verified: false, since: Date.now() }); this.trustChanged();
  }
  /** Nur nach ausdrücklicher Bestätigung (z. B. Server aus einer Sicherung wiederhergestellt): gemerkten Stand einer Fläche vergessen. Danach mit pull(id, 0) neu beginnen. */
  acceptRollback(spaceId: string): void { delete this.trust.spaces[spaceId]; this.spaces.delete(spaceId); this.stale = true; this.trustChanged(); }
  private pin(id: string): SpacePin { return (this.trust.spaces[id] ??= { kv: 0, key: '', from: LEGACY, version: 0, items: {} }); }

  /* ---------- Flächen ---------- */
  async listSpaces(): Promise<Space[]> {
    const before = new Map(Object.entries(this.trust.spaces).map(([id, p]) => [id, { kv: p.kv, version: p.version }])); // Stand VOR der Anfrage: gleichzeitiges Schreiben ist kein Rückschritt
    this.stale = false;
    const r = await this.call<{ spaces: WireSpace[] }>('GET', '/api/spaces').catch((e) => { this.stale = true; throw e; });
    const out: Space[] = [];
    this.problems.clear();
    for (const s of r.spaces) {
      /* Eine kaputte oder gefälschte Fläche darf die anderen nicht mitreißen */
      try { const sp = await this.openSpace(s, before.get(s.id)); this.spaces.set(s.id, sp); out.push(sp); }
      catch (e) { this.spaces.delete(s.id); this.problems.set(s.id, e instanceof OrdoError ? e : new OrdoError(502, 'space_unreadable')); }
    }
    for (const id of [...this.spaces.keys()]) if (!r.spaces.some((s) => s.id === id)) this.spaces.delete(id);
    return out;
  }
  private async openSpace(s: WireSpace, before?: { kv: number; version: number }): Promise<Held> {
    const { raw, from, members } = await this.unwrap(s), pin = this.pin(s.id), hash = await C.sha256(raw), kv = s.keyVersion;
    if (before && (kv < before.kv || s.version < before.version)) throw new OrdoError(409, 'rollback');
    if (kv < pin.kv) throw new OrdoError(409, 'key_outdated'); // Antwort von vor einem gerade gelaufenen Wechsel
    if ((pin.from !== LEGACY && pin.from !== from) || (kv === pin.kv && pin.key !== hash)) throw new OrdoError(409, 'space_key_changed');
    const key = await C.importAes(raw), meta = await C.openJson<{ name: string }>(key, s.metaCt, 'meta:' + s.id);
    const keys = new Map([[kv, raw]]);
    if (s.prevCt) for (const [v, k] of Object.entries(await C.openJson<Record<string, string>>(key, s.prevCt, `prev:${s.id}:${kv}`))) keys.set(Number(v), C.unb64(k));
    if (pin.kv !== kv || pin.from !== from) { pin.kv = kv; pin.key = hash; pin.from = from; this.trustChanged(); }
    pin.version = Math.max(pin.version, s.version);
    const rekey = s.role !== 'owner' ? undefined : s.needsRekey ? 'needed' as const : s.prevCt ? 'unfinished' as const : undefined;
    return { id: s.id, kind: s.kind, role: s.role, name: meta.name, version: s.version, key, raw, keyVersion: kv, ...(rekey ? { rekey } : {}), from, keys, members, wrapped: s.wrappedKey };
  }
  /* Woher kommt dieser Flächenschlüssel? Von mir selbst (versiegelt) oder nachweislich von einer Person, deren Schlüssel ich mir gemerkt habe. */
  private async unwrap(s: WireSpace, trustSender = true): Promise<{ raw: Uint8Array; from: string; members: Record<string, string> | null }> {
    const me = { privateKey: this.need(this.privateKey), publicKey: this.need(this.publicKey) }, v = C.wrapVersion(s.wrappedKey);
    if (v === 2) { const o = await C.unwrapOwn(s.wrappedKey, this.need(this.dataKey), s.kind, s.id, s.keyVersion); return { raw: C.unb64(o.key), from: '', members: o.members }; }
    if (v === 3 && s.kind === 'team' && s.by) { if (trustSender) await this.know(s.by); return { raw: await C.unwrapFrom(s.wrappedKey, s.by.publicKey, s.id, s.keyVersion, me), from: s.by.publicKey, members: null }; }
    if (v === 1 && !this.strict && s.keyVersion === 1) return { raw: (await C.unwrapSpaceKey(s.wrappedKey, me.privateKey, s.id)).raw, from: LEGACY, members: null };
    throw new OrdoError(502, 'space_key_unauthentic');
  }
  async personalSpace(): Promise<Space> {
    const p = (await this.listSpaces()).find((s) => s.kind === 'personal'); if (p) return p;
    throw [...this.problems.values()][0] ?? new OrdoError(404, 'not_found');
  }

  async createTeamSpace(name: string): Promise<Space> {
    const id = C.randomId(), raw = C.newAesRaw(), key = await C.importAes(raw);
    const wrapped = await C.wrapOwn(this.need(this.dataKey), { key: C.b64(raw), members: {} }, 'team', id, 1);
    await this.call('POST', '/api/spaces', { id, metaCt: await C.sealJson(key, { name }, 'meta:' + id), wrappedKey: wrapped });
    const sp: Held = { id, kind: 'team', role: 'owner', name, version: 0, key, raw, keyVersion: 1, from: '', keys: new Map([[1, raw]]), members: {}, wrapped };
    this.spaces.set(id, sp); Object.assign(this.pin(id), { kv: 1, key: await C.sha256(raw), from: '' }); this.trustChanged();
    return sp;
  }

  /* Einladen: öffentlichen Schlüssel holen, Fingerabdruck zurückgeben (zum Vergleichen), Flächenschlüssel verpacken.
     Hat sich der Schlüssel der Person geändert, wird NICHT eingeladen (KeyChangedError). Wirksam erst nach acceptInvite() der Person. */
  async invite(spaceId: string, email: string, role: 'editor' | 'viewer'): Promise<{ userId: string; fingerprint: string; trust: Trust }> {
    await this.space(spaceId);
    const u = await this.call<{ userId: string; publicKey: string }>('POST', '/api/users/key', { email }), person: Person = { ...u, email: email.trim().toLowerCase() };
    const trust = await this.know(person), me = { privateKey: this.need(this.privateKey), publicKey: this.need(this.publicKey) };
    for (let n = 0; ; n++) {
      const sp = await this.space(spaceId), members = { ...await this.roster(sp), [u.userId]: u.publicKey }, kv = sp.keyVersion;
      const ownKey = await C.wrapOwn(this.need(this.dataKey), { key: C.b64(sp.raw), members }, sp.kind, spaceId, kv);
      try {
        await this.call('POST', `/api/spaces/${spaceId}/members`, { userId: u.userId, role, wrappedKey: await C.wrapFor(sp.raw, u.publicKey, spaceId, kv, me), keyVersion: kv, ownKey, ownKeyWas: sp.wrapped });
        this.stale = true;
        return { userId: u.userId, fingerprint: await C.fingerprint(u.publicKey), trust };
      } catch (e) { if (n < 3 && again(e)) { this.stale = true; continue; } throw e; }
    }
  }
  /* Wer wirklich eingeladen wurde, steht versiegelt beim Schlüssel des Besitzers. Die Liste des Servers allein genügt nicht:
     Er könnte beim Schlüsselwechsel jemanden dazuschmuggeln. (Alte Flächen: einmalig vom Server übernommen und gemerkt.) */
  private async roster(sp: Held): Promise<Record<string, string>> {
    if (sp.members || sp.role !== 'owner') return sp.members ?? {};
    const out: Record<string, string> = {};
    for (const m of await this.members(sp.id)) if (m.userId !== this.userId) { await this.know(m); out[m.userId] = m.publicKey; }
    return out;
  }
  async invitations(): Promise<{ spaceId: string; name: string; role: string; from: string; fingerprint: string; trust: Trust }[]> {
    const r = await this.call<{ invitations: WireSpace[] }>('GET', '/api/invitations'), out = [];
    for (const s of r.invitations) {
      if (!s.by) continue;
      try { const { raw } = await this.unwrap(s, false), meta = await C.openJson<{ name: string }>(await C.importAes(raw), s.metaCt, 'meta:' + s.id);
        out.push({ spaceId: s.id, name: meta.name, role: s.role, from: s.by.email, fingerprint: await C.fingerprint(s.by.publicKey), trust: this.trustOf(s.by) }); } catch { /* nicht von dieser Person: nicht anbieten */ }
    }
    return out;
  }
  /* Annehmen: ab hier ist der Schlüssel der einladenden Person gemerkt */
  async acceptInvite(spaceId: string): Promise<Space> {
    const s = (await this.call<{ invitations: WireSpace[] }>('GET', '/api/invitations')).invitations.find((x) => x.id === spaceId);
    if (!s) throw new OrdoError(404, 'not_found');
    const sp = await this.openSpace(s);
    await this.call('POST', `/api/spaces/${spaceId}/accept`); this.spaces.set(spaceId, sp);
    return sp;
  }
  async declineInvite(spaceId: string): Promise<void> { await this.call('DELETE', `/api/spaces/${spaceId}/members/${this.need(this.userId)}`); }

  /* Entfernen = Zugriff sofort weg UND neuer Flächenschlüssel, damit der alte nichts Neues mehr öffnet. Eigene userId = Fläche verlassen. */
  async removeMember(spaceId: string, userId: string): Promise<void> {
    const sp = userId === this.userId ? null : await this.space(spaceId);
    if (sp?.role !== 'owner') { await this.call('DELETE', `/api/spaces/${spaceId}/members/${userId}`); this.stale = true; return; }
    try { await this.rotate(spaceId, userId); } catch (e) {
      /* Wechsel nicht möglich (z. B. Schlüssel eines anderen Mitglieds geändert): wenigstens den Zugriff sofort nehmen, dann den Grund melden */
      await this.call('DELETE', `/api/spaces/${spaceId}/members/${userId}`); this.stale = true; throw e;
    }
    await this.reencrypt(spaceId).catch(() => { /* der neue Schlüssel gilt schon; Space.rekey bleibt 'unfinished', resumeRekeys() macht weiter */ });
  }
  /** Neuen Flächenschlüssel setzen und alle Objekte umschlüsseln. Nur Besitzer. */
  async rekey(spaceId: string): Promise<{ done: boolean }> { await this.rotate(spaceId); return this.reencrypt(spaceId); }
  /** Nach dem Anmelden aufrufen: holt fällige und unterbrochene Schlüsselwechsel nach */
  async resumeRekeys(): Promise<void> {
    for (const s of await this.listSpaces()) { if (s.rekey === 'needed') await this.rekey(s.id); else if (s.rekey === 'unfinished') await this.reencrypt(s.id); }
  }
  private async rotate(spaceId: string, remove?: string): Promise<void> {
    const me = { privateKey: this.need(this.privateKey), publicKey: this.need(this.publicKey) };
    retry: for (let n = 0; ; n++) {
      this.stale = true;
      const sp = await this.space(spaceId); if (sp.role !== 'owner') throw new OrdoError(403, 'only_owner');
      const known = await this.roster(sp), rest = (await this.members(spaceId)).filter((m) => m.userId !== this.userId && m.userId !== remove), members: Record<string, string> = {};
      for (const m of rest) {
        const pub = known[m.userId];
        if (!pub) { if (n < 2) continue retry; throw new OrdoError(409, 'unknown_member'); } // nie von mir eingeladen (oder gerade eben von meinem anderen Gerät: neu lesen)
        if (pub !== m.publicKey) throw new KeyChangedError({ userId: m.userId, email: m.email, publicKey: m.publicKey }, await C.fingerprint(m.publicKey));
        members[m.userId] = pub;
      }
      const kv = sp.keyVersion + 1, raw = C.newAesRaw(), key = await C.importAes(raw), old = Object.fromEntries([...sp.keys].map(([v, k]) => [v, C.b64(k)]));
      try {
        await this.call('POST', `/api/spaces/${spaceId}/rekey`, {
          keyVersion: kv, ...(remove ? { remove } : {}),
          metaCt: await C.sealJson(key, { name: sp.name }, 'meta:' + spaceId), prevCt: await C.sealJson(key, old, `prev:${spaceId}:${kv}`),
          ownKey: await C.wrapOwn(this.need(this.dataKey), { key: C.b64(raw), members }, sp.kind, spaceId, kv),
          wraps: await Promise.all(Object.entries(members).map(async ([userId, pub]) => ({ userId, wrappedKey: await C.wrapFor(raw, pub, spaceId, kv, me) }))),
        });
        this.stale = true; return;
      } catch (e) { if (n < 3 && again(e)) continue; throw e; }
    }
  }
  /* Objekte umschlüsseln. Jedes Häppchen ist für sich fertig: Abbruch schadet nicht. Unlesbares bleibt liegen und wird nicht gelöscht. */
  private async reencrypt(spaceId: string): Promise<{ done: boolean }> {
    this.stale = true;
    const sp = await this.space(spaceId), kv = sp.keyVersion; let after = '', left = 0;
    for (;;) {
      const r = await this.call<{ keyVersion: number; items: WireItem[] }>('GET', `/api/spaces/${spaceId}/rekey/items?after=${after}`);
      if (r.keyVersion !== kv) throw new OrdoError(409, 'key_outdated');
      const items: { id: string; version: number; ct: string }[] = [];
      for (const i of r.items) { const e = await this.openItem(sp, i); if (e) items.push({ id: i.id, version: i.version, ct: await C.sealJson(sp.key, e, itemAad(spaceId, i.id, kv)) }); }
      for (const part of chunks(items)) left = (await this.call<{ left: number }>('POST', `/api/spaces/${spaceId}/rekey/items`, { keyVersion: kv, items: part })).left;
      if (!r.items.length) { left = (await this.call<{ left: number }>('POST', `/api/spaces/${spaceId}/rekey/items`, { keyVersion: kv, items: [] })).left; break; }
      after = r.items.at(-1)!.id;
    }
    this.stale = true;
    return { done: left === 0 };
  }
  async members(spaceId: string) {
    const m = (await this.call<{ members: { userId: string; role: string; email: string; publicKey: string; status: 'active' | 'invited' }[] }>('GET', `/api/spaces/${spaceId}/members`)).members;
    return m.map((x) => ({ ...x, trust: x.userId === this.userId ? 'verified' as Trust : this.trustOf(x) }));
  }
  async myFingerprint(): Promise<string> { return C.fingerprint(this.need(this.publicKey)); }

  /* ---------- Objekte ---------- */
  private async openItem(sp: Held, i: WireItem): Promise<Envelope | null> {
    const legacy = i.keyVersion === 1 && (sp.from === LEGACY || !this.strict);
    if (i.deleted && !i.ct) return legacy ? { b: 0, x: 1 } : null;
    const raw = sp.keys.get(i.keyVersion); if (!raw) return null;
    const key = i.keyVersion === sp.keyVersion ? sp.key : await C.importAes(raw);
    try { const e = await C.openJson<Envelope>(key, i.ct, itemAad(sp.id, i.id, i.keyVersion)); return Number.isInteger(e.b) && !!e.x === i.deleted && e.b < i.version ? e : null; }
    catch { if (!legacy || i.deleted) return null; }
    try { return { b: 0, d: await C.openJson(key, i.ct, `item:${sp.id}:${i.id}`) }; } catch { return null; } // vor der Umstellung geschrieben
  }
  /* Große Mengen gehen in mehreren Ladungen; jede einzelne ganz oder gar nicht. Zeigt auf dem Server schon ein neuer Schlüssel, wird er geholt und neu verschlüsselt. */
  async push<T>(spaceId: string, changes: { id: string; baseVersion: number; data?: T; deleted?: boolean }[]): Promise<PushResult> {
    const out: PushResult = { version: 0, accepted: [], conflicts: [] }, base = new Map(changes.map((c) => [c.id, c.baseVersion]));
    let todo = changes, tries = 0;
    while (todo.length) {
      const sp = await this.space(spaceId);
      const enc = await Promise.all(todo.map(async (c) => ({ id: c.id, baseVersion: c.baseVersion, deleted: !!c.deleted, ct: await C.sealJson(sp.key, (c.deleted ? { b: c.baseVersion, x: 1 } : { b: c.baseVersion, d: c.data ?? null }) satisfies Envelope, itemAad(spaceId, c.id, sp.keyVersion)) })));
      try {
        for (const part of chunks(enc)) {
          const r = await this.call<PushResult>('POST', `/api/spaces/${spaceId}/items`, { keyVersion: sp.keyVersion, changes: part }), pin = this.pin(spaceId);
          for (const a of r.accepted) {
            const b = base.get(a.id); if (b === undefined || !(a.version > b)) throw new OrdoError(502, 'bad_server');
            if (a.version > (pin.items[a.id]?.[0] ?? 0)) pin.items[a.id] = [a.version, b];
          }
          pin.version = Math.max(pin.version, r.version); this.trustChanged();
          out.version = r.version; out.accepted.push(...r.accepted); out.conflicts.push(...r.conflicts); todo = todo.slice(part.length);
        }
      } catch (e) { if (e instanceof OrdoError && e.code === 'key_outdated' && tries++ < 3) { this.stale = true; continue; } throw e; }
    }
    return out;
  }
  /* Holt alles seit einer Version (über alle Seiten). `damaged` = nicht übernommen, bitte anzeigen: nie still darüber hinweggehen. */
  async pull<T>(spaceId: string, since = 0): Promise<{ version: number; items: Item<T>[]; damaged: Damaged[] }> {
    let sp = await this.space(spaceId);
    const pin = this.pin(spaceId), before = { ...pin.items }, floor = Math.max(pin.version, since), rows: WireItem[] = []; // Stand vor der Anfrage
    let version = since;
    for (;;) {
      const r = await this.call<{ version: number; more: boolean; items: WireItem[] }>('GET', `/api/spaces/${spaceId}/items?since=${version}`);
      rows.push(...r.items);
      if (r.more && !(r.version > version)) throw new OrdoError(502, 'bad_server');
      version = r.version; if (!r.more) break;
    }
    if (version < floor) throw new OrdoError(409, 'rollback'); // der Server zeigt einen älteren Stand, als dieses Gerät schon kannte
    if (rows.some((i) => !sp.keys.has(i.keyVersion))) { this.stale = true; sp = await this.space(spaceId); }
    const damaged: Damaged[] = [], items: Item<T>[] = [], seen = new Set<string>();
    const opened = await Promise.all(rows.map((i) => this.openItem(sp, i)));
    rows.forEach((i, n) => {
      const e = opened[n], k = before[i.id]; seen.add(i.id);
      if (!e) { damaged.push({ id: i.id, version: i.version, reason: 'unreadable' }); return; }
      /* Jede echte neue Fassung beruht auf mindestens der Version, die ich schon kenne. Eine alte Fassung mit neuer Nummer fällt so auf. */
      if (k && (i.version < k[0] || (i.version === k[0] ? e.b !== k[1] : e.b < k[0]))) { damaged.push({ id: i.id, version: i.version, reason: 'rollback' }); return; }
      if (i.version >= (pin.items[i.id]?.[0] ?? 0)) pin.items[i.id] = [i.version, e.b];
      items.push({ id: i.id, version: i.version, deleted: i.deleted, updatedBy: i.updatedBy, updatedAt: i.updatedAt, data: i.deleted ? null : e.d as T });
    });
    if (since === 0) for (const [id, [v]] of Object.entries(before)) if (!seen.has(id)) damaged.push({ id, version: v, reason: 'withheld' });
    pin.version = Math.max(pin.version, version); if (rows.length) this.trustChanged();
    return { version, items, damaged };
  }

  /* ---------- Echtzeit ---------- */
  private ws: WS | null = null;
  private off: (() => void) | null = null;
  /* Anmeldung mit der ersten Nachricht, nie über die Adresse. Danach meldet der Server {type:'hello'}. Reißt die Verbindung ab: {type:'closed'}. */
  connect(onEvent: (e: { type: string; space?: string; version?: number }) => void): () => void {
    const W = this.opts.WebSocket ?? (globalThis as unknown as { WebSocket: new (u: string) => WS }).WebSocket, token = this.need(this.token);
    const ws = new W(this.base.replace(/^http/, 'ws') + '/api/ws'); this.ws = ws;
    let mine = true;
    const off = () => { mine = false; if (this.ws === ws) this.ws = null; ws.close(); };
    ws.onopen = () => ws.send?.(JSON.stringify({ type: 'auth', token }));
    ws.onclose = () => { if (mine) { mine = false; onEvent({ type: 'closed' }); } };
    ws.onmessage = (e) => {
      if (!mine) return;
      let m: { type: string }; try { m = JSON.parse(String(e.data)); } catch { return; } // ungültige Nachricht ignorieren
      if (m?.type === 'spaces') this.stale = true; // Mitglieder oder Schlüssel geändert: vor dem nächsten Zugriff neu holen
      onEvent(m);
    };
    return (this.off = off);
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

  private async space(id: string): Promise<Held> {
    if (this.stale || !this.spaces.has(id)) await this.listSpaces();
    const s = this.spaces.get(id);
    if (!s) throw this.problems.get(id) ?? new OrdoError(404, 'not_found');
    return s;
  }
  private need<T>(v: T | null): T { if (v == null) throw new OrdoError(401, 'not_logged_in'); return v; }
}

const itemAad = (space: string, id: string, kv: number) => `item2:${space}:${id}:${kv}`;
const again = (e: unknown) => e instanceof OrdoError && (e.code === 'members_changed' || e.code === 'key_outdated');
/* Der Server nimmt je Anfrage höchstens 500 Objekte und 4 MB */
function chunks<X extends { ct: string }>(all: X[]): X[][] {
  const out: X[][] = []; let cur: X[] = [], size = 0;
  for (const x of all) { if (cur.length && (cur.length >= 500 || size + x.ct.length > 3_000_000)) { out.push(cur); cur = []; size = 0; } cur.push(x); size += x.ct.length + 200; }
  if (cur.length) out.push(cur);
  return out;
}

/* Lokaler Speicher für Sync: hält den zuletzt bekannten Stand pro Fläche, löst Konflikte nicht still auf. */
export class SpaceSync<T> {
  items = new Map<string, Item<T>>();
  version = 0;
  /** Objekte, die beim Abgleich nicht übernommen wurden; der letzte gute Stand bleibt in `items` */
  damaged = new Map<string, Damaged>();
  constructor(private c: OrdoClient, public spaceId: string) {}
  async pull(): Promise<Item<T>[]> {
    const r = await this.c.pull<T>(this.spaceId, this.version);
    for (const i of r.items) { this.damaged.delete(i.id); if (i.version >= (this.items.get(i.id)?.version ?? 0)) this.items.set(i.id, i); }
    for (const d of r.damaged) this.damaged.set(d.id, d);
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
  /** Ein beschädigtes Objekt bewusst durch diesen Inhalt ersetzen */
  async repair(id: string, data: T): Promise<'ok' | 'conflict'> {
    const d = this.damaged.get(id); if (!d) return this.save(id, data);
    const r = await this.c.push<T>(this.spaceId, [{ id, baseVersion: d.version, data }]);
    if (r.conflicts.length) { await this.pull(); return 'conflict'; }
    this.damaged.delete(id); this.items.set(id, { id, version: r.accepted[0]!.version, deleted: false, data, updatedBy: this.c.userId!, updatedAt: Date.now() });
    return 'ok';
  }
  list(): Item<T>[] { return [...this.items.values()].filter((i) => !i.deleted); }
}
