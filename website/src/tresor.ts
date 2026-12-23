/** Der Tresor zum Ausprobieren. Dasselbe Verfahren wie in ORDO (Argon2id, dann AES-GCM 256), nur mit weniger Rechenaufwand, damit es auch am Handy geht. Nichts wird gespeichert. */
const MASS = { m: 19456, t: 2 }; // ORDO selbst: 65536 und 3
let helfer: Worker | undefined, inhalt: { salz: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer>; daten: Uint8Array<ArrayBuffer> } | undefined;
async function schluessel(losung: string, salz: Uint8Array) {
  helfer ??= new Worker(new URL('./ableiten.ts', import.meta.url), { type: 'module' }); const h = helfer;
  const roh = await new Promise<Uint8Array<ArrayBuffer>>((gut, schlecht) => { h.onmessage = (e) => gut(e.data); h.onerror = () => { helfer = undefined; schlecht(new Error('helfer')); }; h.postMessage({ losung, salz, ...MASS }); });
  return crypto.subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function schliesse(text: string, losung: string) {
  const t0 = performance.now(), salz = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), k = await schluessel(losung, salz), s = (performance.now() - t0) / 1000;
  const daten = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(text))); inhalt = { salz, iv, daten };
  return { platte: btoa(String.fromCharCode(...salz, ...iv, ...daten)), sekunden: s };
}
/** null = falsches Passwort. Es wird nichts verglichen: Mit dem falschen Schlüssel lässt sich der Inhalt einfach nicht entschlüsseln. */
export async function oeffne(losung: string): Promise<string | null> {
  const { salz, iv, daten } = inhalt!, k = await schluessel(losung, salz);
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, daten)); } catch { return null; }
}
export const vergiss = () => { inhalt = undefined; };
