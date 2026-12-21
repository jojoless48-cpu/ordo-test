// Baut die Web-App: ORDO-Oberfläche (aus dem Hauptordner) + verschlüsselter Sync (web/src) nach web/public
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..'), out = join(here, 'public');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'ordo'), join(out, 'ordo'), { recursive: true });
cpSync(join(root, 'meet.html'), join(out, 'meet.html'));
cpSync(join(here, 'src', 'gate.css'), join(out, 'gate.css'));

let html = readFileSync(join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="(ordo\/[^"]+\.js)"><\/script>/g)].map((m) => m[1]).filter((s) => s !== 'ordo/auth.js');
html = html.replace(/\s*<script src="ordo\/[^"]+\.js"><\/script>/g, '');
html = html.replace('</head>', '  <link rel="stylesheet" href="gate.css">\n</head>');
html = html.replace('</body>', `  <script>window.ORDO_SCRIPTS = ${JSON.stringify(scripts)};</script>\n  <script type="module" src="real.js"></script>\n</body>`);
writeFileSync(join(out, 'index.html'), html);
/* Rücksprung nach der Anmeldung beim Anbieter: gibt Code und state an ORDO zurück und schließt sich */
writeFileSync(join(out, 'oauth.html'), `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>ORDO · Anmeldung</title><meta name="referrer" content="no-referrer"></head><body style="font:15px system-ui;padding:24px">Anmeldung abgeschlossen. Dieses Fenster schließt sich.<script>
var q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
var g = function (k) { return q.get(k) || h.get(k); };
if (window.opener) window.opener.postMessage({ type: 'ordo-oauth', code: g('code'), access_token: h.get('access_token'), expires_in: h.get('expires_in'), state: g('state'), error: g('error') }, location.origin);
history.replaceState(null, '', location.pathname); setTimeout(function () { window.close(); }, 300);
</script></body></html>`);

await build({ entryPoints: [join(here, 'src', 'main.ts')], bundle: true, format: 'esm', target: 'es2022', minify: true, sourcemap: false, outfile: join(out, 'real.js') });
console.log('web/public gebaut:', scripts.length, 'ORDO-Skripte');
