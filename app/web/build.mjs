// Baut die Web-App nach web/public: ein Skript, ein Stil, Schrift lokal, alle Namen mit Prüfsumme. Relative Pfade, daher auch unter /app/ lauffähig.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), src = join(here, 'src'), out = join(here, 'public'), tmp = out + '.neu';
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
/* --base44=<App-Kennung>: Ausgabe für Base44 (Anrufe über den Actor „Tisch“, CSP im HTML, weil dort keine eigenen Kopfzeilen gehen) */
const base44 = process.argv.find((a) => a.startsWith('--base44='))?.slice(9) ?? ''; if (base44 && !/^[a-f0-9]{24}$/.test(base44)) throw new Error('App-Kennung?');
/* Browser-KI nur, wenn ihr ausführbarer Teil da ist (node web/ki-holen.mjs) */
const kiDir = join(here, 'ki'), ki = existsSync(kiDir) && readdirSync(kiDir).filter((f) => f.endsWith('.wasm')).length === 4; let arbeiter = '';
if (ki) {
  const k = await build({ entryPoints: { ki: join(src, 'ki/arbeiter.ts') }, bundle: true, format: 'esm', target: ['es2022', 'chrome113', 'safari26'], minify: true, metafile: true, outdir: tmp, legalComments: 'none', entryNames: '[name]-[hash]', external: ['url', 'fs', 'path', 'module', 'ws', 'perf_hooks', 'worker_threads'], logLevel: 'error' });
  arbeiter = './' + basename(Object.keys(k.metafile.outputs)[0]); cpSync(kiDir, join(tmp, 'ki'), { recursive: true });
}
/* Lesen von Fotos: Texterkennung, QR-Codes, iPhone-Bilder. Alles aus festen npm-Fassungen, von Unyo selbst ausgeliefert */
{ const m = join(here, '../node_modules'), z = join(tmp, 'lesen'), nimm = (von, nach) => cpSync(join(m, von), join(z, nach)); mkdirSync(z); nimm('tesseract.js/dist/worker.min.js', 'leser.js'); nimm('tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'kern.js'); for (const l of ['deu', 'eng']) nimm(`@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, l + '.traineddata.gz'); nimm('zxing-wasm/dist/reader/zxing_reader.wasm', 'codes.wasm'); await build({ entryPoints: [join(src, 'ki/heic.ts')], outfile: join(z, 'heic.js'), bundle: true, minify: true, format: 'iife', external: ['fs', 'path', 'crypto'], logLevel: 'error' }); }
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self' wss://actors.base44-realtime.dev http://127.0.0.1:* http://localhost:* https://huggingface.co https://*.huggingface.co https://*.hf.co; img-src 'self' blob: data:; media-src blob:; font-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'";
const csp = base44 ? `<meta http-equiv="Content-Security-Policy" content="${CSP}">\n` : '';
const r = await build({
  entryPoints: { ordo: join(src, 'main.ts'), stil: join(src, 'design/stil.css'), gast: join(src, 'call/gast.ts'), schrift: join(src, 'design/schrift.css') },
  bundle: true, format: 'esm', target: ['es2022', 'chrome111', 'safari16.4', 'firefox113'], minify: true, metafile: true, outdir: tmp, legalComments: 'none',
  entryNames: '[name]-[hash]', assetNames: '[name]-[hash]', loader: { '.woff2': 'file' }, logLevel: 'warning', define: { __KI_ARBEITER__: JSON.stringify(arbeiter), __BASE44__: JSON.stringify(base44), __PROGRAMM__: JSON.stringify(process.argv.includes('--programm')) },
});
const files = Object.entries(r.metafile.outputs).map(([f, o]) => ({ f: basename(f), e: o.entryPoint, css: o.cssBundle && basename(o.cssBundle) }));
const js = (n) => files.find((x) => x.e?.endsWith(n)), css = js('design/stil.css').f, main = js('src/main.ts').f, gast = js('call/gast.ts'), schrift = js('design/schrift.css').f, callCss = js('src/main.ts').css;
cpSync(join(src, 'assets'), tmp, { recursive: true });
const font = readdirSync(tmp).find((f) => f.startsWith('geist-latin-wght'));
writeFileSync(join(tmp, 'index.html'), `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
${csp}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#EEF0F1">
<title>Unyo</title>
<link rel="icon" href="./zeichen.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="./zeichen-180.png">
<link rel="manifest" href="./app.webmanifest">
<link rel="preload" href="./${font}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="./${callCss}">
<link rel="stylesheet" href="./${css}">
<script type="module" src="./${main}"></script>
</head>
<body>
<div id="ordo"></div>
<noscript>Unyo braucht JavaScript. Alles bleibt dabei auf deinem Gerät.</noscript>
</body>
</html>
`);
const meet = readFileSync(join(src, 'call/gast.html'), 'utf8').replace('<meta charset="utf-8">\n', `<meta charset="utf-8">\n${csp}`).replace('<link rel="stylesheet" href="./gast.css">', `<link rel="icon" href="./zeichen.svg" type="image/svg+xml">\n<link rel="stylesheet" href="./${schrift}">\n<link rel="stylesheet" href="./${gast.css}">`).replace('src="./gast.js"', `src="./${gast.f}"`);
writeFileSync(join(tmp, 'meet.html'), meet);
writeFileSync(join(tmp, 'app.webmanifest'), JSON.stringify({ name: 'Unyo', short_name: 'Unyo', lang: 'de', start_url: './', scope: './', display: 'standalone', background_color: '#EEF0F1', theme_color: '#EEF0F1', icons: [{ src: './zeichen-192.png', sizes: '192x192', type: 'image/png' }, { src: './zeichen-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: './zeichen-maske-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }));
/* Nur die App-Hülle; der Name des Speichers hängt am Inhalt, alte werden beim Wechsel entfernt */
const shell = readdirSync(tmp).filter((f) => !f.startsWith('gast') && !f.startsWith('ki') && f !== 'lesen' && f !== 'meet.html' && f !== 'sw.js' && f !== 'index.html'), v = createHash('sha256').update(readFileSync(join(tmp, 'index.html'))).update(shell.join()).digest('hex').slice(0, 12);
writeFileSync(join(tmp, 'sw.js'), readFileSync(join(src, 'sw.js'), 'utf8').replace('__NAME__', 'ordo-' + v).replace('__DATEIEN__', JSON.stringify(['./', ...shell.map((f) => './' + f)])));
rmSync(out, { recursive: true, force: true }); renameSync(tmp, out);
console.log('web/public gebaut:', Object.values(r.metafile.outputs).reduce((n, o) => n + o.bytes, 0) >> 10, 'KB');
