import { defineConfig } from 'vite';
import { resolve } from 'node:path';
const seite = (n) => resolve(import.meta.dirname, `${n}.html`);
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // Kein Einbetten als data:-Adresse, damit eine strenge CSP (font-src 'self') genügt.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: Object.fromEntries(['index', 'laden', 'impressum', 'datenschutz', 'abmelden', 'bestaetigt'].map((n) => [n, seite(n)])) },
  },
});
