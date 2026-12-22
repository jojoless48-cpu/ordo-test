/* Anruf „Am Tisch“: Schlüssel und versiegelte Signale.
   Der Raumschlüssel (32 Byte Zufall) steht im Link hinter dem # oder im verschlüsselten Klingeln, nie beim Server.
     Raumschlüssel --HKDF--> room   Raum-ID (sieht der Server)
                   --HKDF--> proof  Beitritts-Nachweis (sieht der Server, daraus lässt sich nichts zurückrechnen)
                   --HKDF--> mix    geht in jeden Paar-Schlüssel ein (sieht der Server nie)
   Jede Person hat pro Gespräch ein eigenes ECDH-Paar; ihre Kennung IST die Prüfsumme des öffentlichen Schlüssels.
   Signale zwischen zwei Personen sind mit einem Paar-Schlüssel aus ECDH + mix versiegelt. Darum kann auch jemand,
   der nur den Link hat und noch wartet, weder mitlesen noch sich als jemand am Tisch ausgeben.
   Die Kennung des Gastgebers steht mit im Link: Nur seine Gästeliste zählt. */
const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
const bs = (u: Uint8Array): BufferSource => u as unknown as BufferSource;

export const toUrl = (u: Uint8Array): string => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const fromUrl = (s: string): Uint8Array => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const random = (n: number): Uint8Array => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const shortId = (): string => toUrl(random(9));
const sha256 = async (u: Uint8Array): Promise<Uint8Array> => new Uint8Array(await subtle.digest('SHA-256', bs(u)));
const join = (...p: Uint8Array[]): Uint8Array => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };

/* ---------- Raum ---------- */
export interface RoomSecret { key: Uint8Array; host: string }
export interface RoomKeys { room: string; proof: string; mix: Uint8Array }

/** Das, was im Link hinter # steht: Raumschlüssel (32) + Kennung des Gastgebers (16) = 64 Zeichen */
export const encodeSecret = (s: RoomSecret): string => toUrl(join(s.key, fromUrl(s.host)));
export function decodeSecret(text: string): RoomSecret | null {
  if (!/^[A-Za-z0-9_-]{64}$/.test(text)) return null;
  const u = fromUrl(text);
  return { key: u.slice(0, 32), host: toUrl(u.slice(32)) };
}
export async function roomKeys(key: Uint8Array): Promise<RoomKeys> {
  if (key.length !== 32) throw new Error('Raumschlüssel hat die falsche Länge');
  const hk = await subtle.importKey('raw', bs(key), 'HKDF', false, ['deriveBits']);
  const part = async (info: string, bytes: number) => new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: bs(enc.encode('ordo-tisch-v1')), info: bs(enc.encode(info)) }, hk, bytes * 8));
  return { room: toUrl(await part('raum', 16)), proof: toUrl(await part('beitritt', 32)), mix: await part('signal', 32) };
}

/* ---------- Person ---------- */
export interface Card { id: string; pub: string }
export interface Identity extends Card { priv: CryptoKey }
const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
export const idOf = async (pub: string): Promise<string> => toUrl((await sha256(fromUrl(pub))).slice(0, 16));
export async function newIdentity(): Promise<Identity> {
  const kp = await subtle.generateKey(EC, true, ['deriveBits']) as CryptoKeyPair;
  const pub = toUrl(new Uint8Array(await subtle.exportKey('raw', kp.publicKey)));
  return { id: await idOf(pub), pub, priv: kp.privateKey };
}
/* Nur für „Seite neu geladen“: bleibt im Fenster (sessionStorage) und wird beim Gehen gelöscht */
export const exportIdentity = async (i: Identity): Promise<JsonWebKey> => subtle.exportKey('jwk', i.priv);
export async function importIdentity(jwk: JsonWebKey): Promise<Identity> {
  const priv = await subtle.importKey('jwk', jwk, EC, true, ['deriveBits']);
  const pub = toUrl(join(new Uint8Array([4]), fromUrl(jwk.x!), fromUrl(jwk.y!)));
  return { id: await idOf(pub), pub, priv };
}

/* ---------- Versiegelte Signale ---------- */
export const MAX_AGE = 90_000;
export const MAX_SIGNAL = 60_000;
export class SignalError extends Error { constructor(public code: 'stale' | 'replay' | 'identity' | 'broken' | 'size') { super(code); } }

/** Versiegelt und öffnet Signale. Gebunden an Raum, Absender und Empfänger; mit Zeit und Einmalnummer gegen Wiederholung. */
export class Sealer {
  private keys = new Map<string, Promise<CryptoKey>>();
  private seen = new Map<string, number>();
  /** clock = gemeinsame Uhr (Server-Zeit), damit falsch gestellte Geräteuhren keinen Anruf verhindern */
  constructor(private k: RoomKeys, private me: Identity, private clock: () => number = Date.now) {}

  private pair(o: Card): Promise<CryptoKey> {
    let p = this.keys.get(o.id);
    if (!p) { p = this.derive(o); this.keys.set(o.id, p); p.catch(() => this.keys.delete(o.id)); }
    return p;
  }
  private async derive(o: Card): Promise<CryptoKey> {
    if (o.id === this.me.id || await idOf(o.pub) !== o.id) throw new SignalError('identity');
    const pub = await subtle.importKey('raw', bs(fromUrl(o.pub)), EC, false, []);
    const dh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: pub }, this.me.priv, 256));
    const hk = await subtle.importKey('raw', bs(join(dh, this.k.mix)), 'HKDF', false, ['deriveKey']);
    const info = ['paar', this.k.room, ...[this.me.id, o.id].sort()].join('|');
    return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: bs(enc.encode('ordo-tisch-v1')), info: bs(enc.encode(info)) }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  private aad = (from: string, to: string) => bs(enc.encode(['ordo-tisch-v1', this.k.room, from, to].join('|')));

  async seal(to: Card, data: unknown): Promise<string> {
    const iv = random(12), body = enc.encode(JSON.stringify({ t: Math.round(this.clock()), n: toUrl(random(12)), d: data }));
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: bs(iv), additionalData: this.aad(this.me.id, to.id) }, await this.pair(to), bs(body)));
    const out = toUrl(join(iv, ct));
    if (out.length > MAX_SIGNAL) throw new SignalError('size');
    return out;
  }
  async open(from: Card, ct: string): Promise<unknown> {
    if (ct.length > MAX_SIGNAL) throw new SignalError('size');
    let x: { t: number; n: string; d: unknown };
    const key = await this.pair(from);
    try {
      const u = fromUrl(ct);
      x = JSON.parse(dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: bs(u.slice(0, 12)), additionalData: this.aad(from.id, this.me.id) }, key, bs(u.slice(12)))));
    } catch { throw new SignalError('broken'); }
    if (typeof x?.t !== 'number' || typeof x.n !== 'string') throw new SignalError('broken');
    const now = this.clock();
    if (Math.abs(now - x.t) > MAX_AGE) throw new SignalError('stale');
    const n = from.id + x.n;
    if (this.seen.has(n)) throw new SignalError('replay');
    this.seen.set(n, x.t);
    if (this.seen.size > 4000) for (const [k, t] of this.seen) if (now - t > MAX_AGE) this.seen.delete(k);
    return x.d;
  }
}

/* ---------- Sicherheitscode ----------
   Beide legen sich zuerst fest (commit), dann erst zeigen sie ihre Zufallszahl. So kann niemand dazwischen so lange
   Schlüssel ausprobieren, bis zwei kurze Codes zufällig gleich aussehen: er hat genau einen Versuch. */
export interface Half { id: string; fp: string; nonce: string }
export const commitOf = async (h: Half): Promise<string> => toUrl(await sha256(enc.encode(['festlegung', h.id, h.fp, h.nonce].join('|'))));
/** Fingerabdruck aus der Verbindungsbeschreibung; null, wenn er fehlt oder mehrere verschiedene drinstehen */
export function fingerprintOf(sdp: string | undefined): string | null {
  const all = new Set([...(sdp ?? '').matchAll(/^a=fingerprint:(\S+) ([0-9A-F:]+)\s*$/gim)].map((m) => m[1]!.toLowerCase() + ' ' + m[2]!.toUpperCase()));
  if (all.size !== 1) return null;
  const f = [...all][0]!;
  return f.startsWith('sha-256 ') ? f : null;
}
/** Acht Ziffern, jede gleich wahrscheinlich: Bytes ab 250 werden verworfen statt mit % verbogen */
export async function safetyCode(room: string, a: Half, b: Half): Promise<string> {
  const base = enc.encode(['code', room, ...[a, b].map((h) => [h.id, h.fp, h.nonce].join('/')).sort()].join('|'));
  let out = '';
  for (let i = 0; out.length < 8; i++) for (const x of await sha256(join(base, new Uint8Array([i])))) if (x < 250 && out.length < 8) out += String(x % 10);
  return out.slice(0, 4) + ' ' + out.slice(4);
}
