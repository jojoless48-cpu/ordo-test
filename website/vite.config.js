import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
const seite = (n) => resolve(import.meta.dirname, `${n}.html`);
/* Angaben für Impressum und Datenschutz stehen NICHT im öffentlichen Repo, sondern in rechtliches.json (siehe rechtliches.beispiel.json).
   Ohne sie bricht der Bau mit VEROEFFENTLICHEN=1 ab, damit nie eine Seite mit Lücken online geht. */
const datei = resolve(import.meta.dirname, 'rechtliches.json'), da = existsSync(datei), angaben = JSON.parse(readFileSync(da ? datei : resolve(import.meta.dirname, 'rechtliches.beispiel.json'), 'utf8')), post = !!process.env.VITE_NEWSLETTER_URL || !!process.env.PRUEFUNG;
if (!da && process.env.VEROEFFENTLICHEN) throw new Error('rechtliches.json fehlt');
const sicher = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const fuellen = { name: 'angaben', transformIndexHtml: { order: 'pre', handler: (h) => h.replace(post ? /<!--OHNE-->[\s\S]*?<!--\/OHNE-->/g : /<!--NEWSLETTER-->[\s\S]*?<!--\/NEWSLETTER-->/g, '').replace(angaben.MAC === 'nein' ? /<!--MAC-->[\s\S]*?<!--\/MAC-->/g : /<!--OHNEMAC-->[\s\S]*?<!--\/OHNEMAC-->/g, '').replace(/%([A-Z]+)%/g, (g, k) => (k in angaben ? sicher(angaben[k]) : g)).replace('<meta charset="utf-8">', process.env.VEROEFFENTLICHEN ? '<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; img-src \'self\' blob: data:; font-src \'self\'; connect-src \'self\'; form-action \'self\'; base-uri \'none\'">' : '<meta charset="utf-8">') } };
export default defineConfig({
  plugins: [fuellen],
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
