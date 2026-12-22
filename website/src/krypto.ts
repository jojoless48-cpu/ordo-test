/** Echte Verschlüsselung für die Schleuse: AES-GCM, 256 Bit, Schlüssel nur im Speicher dieses Tabs und nicht auslesbar. */
let schluessel: Promise<CryptoKey> | undefined;
const holen = () => (schluessel ??= crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) as Promise<CryptoKey>);
export const kannVerschluesseln = () => !!globalThis.crypto?.subtle;
export async function verschluessle(text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12)), aus = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await holen(), new TextEncoder().encode(text)));
  const alles = new Uint8Array(12 + aus.length); alles.set(iv); alles.set(aus, 12);
  return btoa(String.fromCharCode(...alles));
}
export async function entschluessle(b64: string): Promise<string> {
  const a = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, await holen(), a.slice(12)));
}
