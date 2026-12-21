/* ORDO Ende-zu-Ende-Verschlüsselung (läuft im Browser, in der App und in Node 20+, nur WebCrypto + Argon2id).
   Schlüssel-Kette:
     Passwort --Argon2id--> authKey (geht an den Server, nur zur Anmeldung) + masterKey (bleibt auf dem Gerät)
     masterKey entschlüsselt den Datenschlüssel; der Datenschlüssel entschlüsselt den privaten ECDH-Schlüssel.
     Jede Fläche hat einen eigenen Flächenschlüssel (AES-256-GCM). Er wird für jedes Mitglied mit dessen
     öffentlichem Schlüssel verpackt (ECDH P-256 + HKDF). Objekte werden mit dem Flächenschlüssel verschlüsselt,
     gebunden an Fläche und Objekt-ID (AAD), damit der Server sie nicht vertauschen kann. */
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
const importPublic = (spkiB64: string) => subtle.importKey('spki', bs(unb64(spkiB64)), { name: 'ECDH', namedCurve: 'P-256' }, false, []);

async function wrapKeyFrom(priv: CryptoKey, pub: CryptoKey, salt: Uint8Array): Promise<CryptoKey> {
  const bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const hk = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: bs(salt), info: bs(enc.encode('ordo-space-key-v1')) }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/* Flächenschlüssel für einen Empfänger verpacken (nur dessen privater Schlüssel kann ihn öffnen) */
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
