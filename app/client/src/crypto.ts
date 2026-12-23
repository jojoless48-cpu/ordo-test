/* Unyo Ende-zu-Ende-Verschlüsselung (läuft im Browser, in der App und in Node 20+, nur WebCrypto + Argon2id).
   Schlüssel-Kette:
     Passwort --Argon2id--> authKey (geht an den Server, nur zur Anmeldung) + masterKey (bleibt auf dem Gerät)
     masterKey entschlüsselt den Datenschlüssel; der Datenschlüssel entschlüsselt den privaten ECDH-Schlüssel.
     Jede Fläche hat einen eigenen Flächenschlüssel (AES-256-GCM). Er wird für jedes Mitglied mit dessen
     öffentlichem Schlüssel verpackt (ECDH P-256 + HKDF). Objekte werden mit dem Flächenschlüssel verschlüsselt,
     gebunden an Fläche, Objekt-ID und Schlüssel-Version (AAD), damit der Server sie nicht vertauschen kann. */
import { argon2id } from 'hash-wasm';

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
/* WebCrypto erwartet ArrayBuffer-gestützte Ansichten; Uint8Array ist zur Laufzeit genau das. */
const bs = (u: Uint8Array): BufferSource => u as unknown as BufferSource;

export const b64 = (u: Uint8Array): string => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
export const unb64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const randomBytes = (n: number): Uint8Array => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const randomId = (): string => b64(randomBytes(16)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export interface Kdf { alg: 'argon2id'; salt: string; m: number; t: number; p: number }
/* Standard: 64 MiB, 3 Durchläufe (OWASP-Empfehlung für Argon2id). Tests dürfen kleinere Werte nutzen. */
export const newKdf = (o: Partial<Kdf> = {}): Kdf => ({ alg: 'argon2id', salt: b64(randomBytes(16)), m: 65536, t: 3, p: 1, ...o });

/* Die Werte kommen beim Anmelden vom Server. Ein bösartiger Server könnte winzige schicken, um das Passwort leicht zu erraten,
   oder riesige, um das Gerät lahmzulegen. Deshalb Unter- und Obergrenze auf dem Gerät. */
export const MIN_KDF = { m: 65536, t: 3, p: 1 };
export function checkKdf(k: Kdf, min: Partial<Pick<Kdf, 'm' | 't'>> = {}): Kdf {
  const int = (n: unknown, lo: number, hi: number) => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;
  let salt = 0; try { salt = unb64(k.salt).length; } catch { /* 0 */ }
  if (k?.alg !== 'argon2id' || !int(k.m, min.m ?? MIN_KDF.m, 1 << 20) || !int(k.t, min.t ?? MIN_KDF.t, 10) || !int(k.p, 1, 4) || salt < 16) throw new Error('weak_kdf');
  return k;
}

export async function deriveFromPassword(password: string, kdf: Kdf): Promise<{ authKey: string; masterKey: CryptoKey }> {
  if (kdf.alg !== 'argon2id') throw new Error('Unbekanntes Verfahren');
  const out = await argon2id({ password: password.normalize('NFKC'), salt: unb64(kdf.salt), parallelism: kdf.p, iterations: kdf.t, memorySize: kdf.m, hashLength: 64, outputType: 'binary' });
  const authKey = b64(out.slice(0, 32));
  const masterKey = await subtle.importKey('raw', bs(out.slice(32, 64)), 'AES-GCM', false, ['encrypt', 'decrypt']);
  out.fill(0);
  return { authKey, masterKey };
}

/* AES-256-GCM: Ergebnis = base64(iv(12) || Chiffretext+Tag) */
export async function seal(key: CryptoKey, data: Uint8Array, aad = ''): Promise<string> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: bs(iv), additionalData: bs(enc.encode(aad)) }, key, bs(data)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64(out);
}
export async function open(key: CryptoKey, sealed: string, aad = ''): Promise<Uint8Array> {
  const u = unb64(sealed);
  if (u.length < 28) throw new Error('Daten beschädigt');
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: bs(u.slice(0, 12)), additionalData: bs(enc.encode(aad)) }, key, bs(u.slice(12))));
}
export const sealJson = (key: CryptoKey, v: unknown, aad = '') => seal(key, enc.encode(JSON.stringify(v)), aad);
export const openJson = async <T,>(key: CryptoKey, s: string, aad = ''): Promise<T> => JSON.parse(dec.decode(await open(key, s, aad))) as T;

export const newAesRaw = () => randomBytes(32);
export const importAes = (raw: Uint8Array) => subtle.importKey('raw', bs(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);

/* ECDH P-256 Schlüsselpaar für das Teilen von Flächen */
export async function newKeyPair(): Promise<{ publicKey: string; privatePkcs8: Uint8Array; privateKey: CryptoKey }> {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const pub = new Uint8Array(await subtle.exportKey('spki', kp.publicKey));
  const priv = new Uint8Array(await subtle.exportKey('pkcs8', kp.privateKey));
  return { publicKey: b64(pub), privatePkcs8: priv, privateKey: await subtle.importKey('pkcs8', bs(priv), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) };
}
export const importPrivate = (pkcs8: Uint8Array) => subtle.importKey('pkcs8', bs(pkcs8), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
/* Öffentlichen Schlüssel aus dem eigenen privaten berechnen: dem vom Server gelieferten darf man nicht trauen,
   sonst verpackte das Gerät eigene Flächenschlüssel für den Server. */
export async function publicFromPrivate(pkcs8: Uint8Array): Promise<string> {
  const k = await subtle.exportKey('jwk', await subtle.importKey('pkcs8', bs(pkcs8), { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']));
  const pub = await subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: k.x!, y: k.y! }, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  return b64(new Uint8Array(await subtle.exportKey('spki', pub)));
}
export const sha256 = async (u: Uint8Array): Promise<string> => b64(new Uint8Array(await subtle.digest('SHA-256', bs(u))));
const importPublic = (spkiB64: string) => subtle.importKey('spki', bs(unb64(spkiB64)), { name: 'ECDH', namedCurve: 'P-256' }, false, []);

async function wrapKeyFrom(priv: CryptoKey, pub: CryptoKey, salt: Uint8Array, info = 'ordo-space-key-v1'): Promise<CryptoKey> {
  const bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const hk = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: bs(salt), info: bs(enc.encode(info)) }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/* Verpackungen eines Flächenschlüssels:
     v2 = für mich selbst, mit meinem Datenschlüssel versiegelt. Der Server kann so etwas nicht herstellen.
     v3 = für ein Mitglied, mit Absender: innen mit dem gemeinsamen ECDH-Schlüssel der beiden festen Schlüsselpaare versiegelt,
          außen mit einem Einmal-Schlüssel (dieselben zwei ECDH-Schritte wie im Absender-Modus von HPKE, RFC 9180).
          Der Empfänger merkt damit, wenn der Server oder ein anderes Mitglied einen Schlüssel unterschiebt.
     v1 = alt, ohne Absender; nur noch lesbar für Konten von vor der Umstellung. */
export function wrapVersion(wrapped: string): number { try { return (JSON.parse(dec.decode(unb64(wrapped))) as { v: number }).v; } catch { return 0; } }
export interface OwnKey { key: string; members: Record<string, string> }
const ownAad = (kind: string, id: string, kv: number) => `own:${kind}:${id}:${kv}`;
export const wrapOwn = async (dataKey: CryptoKey, o: OwnKey, kind: string, id: string, kv: number) => b64(enc.encode(JSON.stringify({ v: 2, c: await sealJson(dataKey, o, ownAad(kind, id, kv)) })));
export const unwrapOwn = (wrapped: string, dataKey: CryptoKey, kind: string, id: string, kv: number) => openJson<OwnKey>(dataKey, (JSON.parse(dec.decode(unb64(wrapped))) as { c: string }).c, ownAad(kind, id, kv));

const authAad = (id: string, kv: number, from: string, to: string) => `space3:${id}:${kv}:${from}:${to}`;
export async function wrapFor(raw: Uint8Array, to: string, id: string, kv: number, me: { privateKey: CryptoKey; publicKey: string }): Promise<string> {
  const eph = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair, pub = await importPublic(to);
  const ephPub = new Uint8Array(await subtle.exportKey('spki', eph.publicKey)), aad = authAad(id, kv, me.publicKey, to);
  const inner = await seal(await wrapKeyFrom(me.privateKey, pub, ephPub, 'ordo-space-auth-v3'), raw, aad);
  return b64(enc.encode(JSON.stringify({ v: 3, e: b64(ephPub), c: await seal(await wrapKeyFrom(eph.privateKey, pub, ephPub, 'ordo-space-key-v3'), unb64(inner), aad) })));
}
export async function unwrapFrom(wrapped: string, from: string, id: string, kv: number, me: { privateKey: CryptoKey; publicKey: string }): Promise<Uint8Array> {
  const w = JSON.parse(dec.decode(unb64(wrapped))) as { v: number; e: string; c: string }, ephPub = unb64(w.e), aad = authAad(id, kv, from, me.publicKey);
  const inner = await open(await wrapKeyFrom(me.privateKey, await importPublic(w.e), ephPub, 'ordo-space-key-v3'), w.c, aad);
  return open(await wrapKeyFrom(me.privateKey, await importPublic(from), ephPub, 'ordo-space-auth-v3'), b64(inner), aad);
}

/* Alte Verpackung (v1): Flächenschlüssel für einen Empfänger verpacken (nur dessen privater Schlüssel kann ihn öffnen) */
export async function wrapSpaceKey(spaceRaw: Uint8Array, recipientPublicKey: string, spaceId: string): Promise<string> {
  const eph = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const ephPub = new Uint8Array(await subtle.exportKey('spki', eph.publicKey));
  const k = await wrapKeyFrom(eph.privateKey, await importPublic(recipientPublicKey), ephPub);
  const c = await seal(k, spaceRaw, 'space:' + spaceId);
  return b64(enc.encode(JSON.stringify({ v: 1, e: b64(ephPub), c })));
}
export async function unwrapSpaceKey(wrapped: string, myPrivate: CryptoKey, spaceId: string): Promise<{ key: CryptoKey; raw: Uint8Array }> {
  const w = JSON.parse(dec.decode(unb64(wrapped))) as { v: number; e: string; c: string };
  if (w.v !== 1) throw new Error('Unbekannte Schlüssel-Version');
  const ephPub = unb64(w.e);
  const k = await wrapKeyFrom(myPrivate, await subtle.importKey('spki', bs(ephPub), { name: 'ECDH', namedCurve: 'P-256' }, false, []), ephPub);
  const raw = await open(k, w.c, 'space:' + spaceId);
  return { key: await importAes(raw), raw };
}

/* Einfache Prüfung gegen Passwörter, die jeder zuerst probiert. Kein Zwang zu Sonderzeichen: Länge und eigene Wörter zählen. */
const COMMON = 'passwort password kennwort geheim secret hallo hello qwertz qwerty asdfgh yxcvbn zxcvbn willkommen welcome iloveyou ichliebedich schatz admin administrator login master ordo test sommer winter herbst fruehling frühling summer spring autumn montag freitag januar februar maerz märz april juni juli august september oktober november dezember fussball fußball football baseball bayern schalke dragon monkey princess sunshine shadow computer internet deutschland berlin hamburg muenchen münchen letmein changeme default user benutzer michael'.split(' ').sort((a, b) => b.length - a.length);
const ROWS = ['1234567890', '0987654321', 'qwertzuiopü', 'qwertyuiop', 'asdfghjklöä', 'yxcvbnm', 'zxcvbnm', 'abcdefghijklmnopqrstuvwxyz'];
export function passwordProblem(password: string, about: string[] = []): 'password_too_short' | 'password_too_easy' | null {
  const p = password.normalize('NFKC'); if ([...p].length < 10) return 'password_too_short';
  let s = p.toLowerCase();
  if (new Set(s).size < 5 || /^(.{1,6}?)\1+.{0,3}$/.test(s)) return 'password_too_easy';                 // aaaaaaaaaa, abcabcabcabc
  const leet = s.replace(/\d{2,}/g, ' ').replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/[1!]/g, 'i').replace(/0/g, 'o').replace(/[$5]/g, 's');
  const strip = (t: string) => {
    for (const w of [...about.flatMap((a) => a.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter((x) => x.length > 2), ...COMMON]) t = t.split(w).join(' ');
    for (const r of ROWS) for (const row of [r, [...r].reverse().join('')]) for (let n = row.length; n >= 3; n--) for (let i = 0; i + n <= row.length; i++) t = t.split(row.slice(i, i + n)).join(' ');
    return t;
  };
  const digits = (p.match(/\d/g) ?? []).length; if (digits === p.length) return new Set(strip(s).replace(/ /g, '')).size >= 6 && digits >= 14 ? null : 'password_too_easy';
  const rest = (t: string) => new Set(strip(t).replace(/(.)\1{2,}/gu, ' ').replace(/[\d\s\p{P}\p{S}]/gu, '')).size, other = (p.match(/[\d\p{P}\p{S}]/gu) ?? []).length;
  /* Es muss etwas Eigenes übrig bleiben, wenn man Allerweltswörter, Tastenreihen und Zahlen wegnimmt */
  const own = Math.min(rest(s), rest(leet));
  return own >= 3 || (own >= 2 && other >= 5 && new Set(s).size >= 9) ? null : 'password_too_easy';
}
export const PASSWORD_HELP = {
  password_too_short: 'Nimm mindestens 10 Zeichen. Am besten drei oder vier Wörter, die nur für dich zusammengehören.',
  password_too_easy: 'Das würde jemand schnell erraten. Nimm drei oder vier Wörter, die nur für dich zusammengehören.',
} as const;

/* Fingerabdruck eines öffentlichen Schlüssels, zum Vergleichen unter Mitgliedern (Schutz gegen untergeschobene Schlüssel) */
export async function fingerprint(publicKey: string): Promise<string> {
  const h = new Uint8Array(await subtle.digest('SHA-256', bs(unb64(publicKey))));
  return Array.from(h.slice(0, 10), (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g)!.join(' ');
}

/* Wiederherstellungsschlüssel: 32 Zufallsbytes, lesbar als 13 Vierergruppen (Crockford-Base32, ohne I, L, O, U).
   Daraus entstehen per HKDF ein Anmeldeschlüssel für die Wiederherstellung und ein Schlüssel, der den Datenschlüssel verpackt. */
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newRecoveryKey(): string {
  const bytes = randomBytes(32); let bits = 0, val = 0, out = '';
  for (const x of bytes) { val = (val << 8) | x; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out.match(/.{1,4}/g)!.join('-');
}
function recoveryBytes(key: string): Uint8Array {
  const s = key.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 52) throw new Error('Wiederherstellungsschlüssel unvollständig');
  let bits = 0, val = 0; const out: number[] = [];
  for (const ch of s) { const i = B32.indexOf(ch); if (i < 0) throw new Error('Ungültiges Zeichen im Schlüssel'); val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return new Uint8Array(out.slice(0, 32));
}
export async function deriveFromRecovery(key: string): Promise<{ authKey: string; wrapKey: CryptoKey }> {
  const hk = await subtle.importKey('raw', bs(recoveryBytes(key)), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const salt = bs(enc.encode('ordo-recovery-v1'));
  const auth = new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: bs(enc.encode('auth')) }, hk, 256));
  const wrapKey = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: bs(enc.encode('wrap')) }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { authKey: b64(auth), wrapKey };
}
