/** Rechnet in einem eigenen Faden, damit die Seite dabei nicht hängt: Passwort + Salz → Schlüssel (Argon2id). */
import { argon2id } from '@noble/hashes/argon2.js';
addEventListener('message', (e: MessageEvent<{ losung: string; salz: Uint8Array; m: number; t: number }>) => { const { losung, salz, m, t } = e.data; postMessage(argon2id(new TextEncoder().encode(losung.normalize('NFKC')), salz, { m, t, p: 1, dkLen: 32 })); });
