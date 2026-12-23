/* Gemeinsames Werkzeug der Anruf-Tests: Server, Bündel, Fenster. Startet und beendet nur, was es selbst gestartet hat. */
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../server/src/app.ts';
import { openPglite } from '../server/src/db.ts';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function lab(o = {}) {
  const out = async (entry) => { const r = await build({ entryPoints: [here(entry)], bundle: true, write: false, outdir: '/x', format: 'esm', target: 'es2022', logLevel: 'error' }); return { js: r.outputFiles.find((f) => f.path.endsWith('.js')).text, css: r.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '' }; };
  const [app_, gast] = await Promise.all([out('./call-harness.ts'), out('../web/src/call/gast.ts')]);
  const face = "@font-face{font-family:'Geist Variable';src:url(/font.woff2) format('woff2');font-weight:100 900}";
  const files = {
    '/test': ['text/html', `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ORDO</title><link rel="stylesheet" href="/test.css"><script type="module" src="/test.js"></script><body><div id="app"></div></body></html>`],
    '/test.js': ['text/javascript', app_.js], '/test.css': ['text/css', face + app_.css], ...Object.fromEntries(['/gast', '/meet'].map((p) => [p, ['text/html', readFileSync(here('../web/src/call/gast.html'), 'utf8')]])), '/gast.js': ['text/javascript', gast.js], '/gast.css': ['text/css', face + gast.css],
    '/font.woff2': ['font/woff2', readFileSync(here('../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'))],
  };
  let port = 0, db = await openPglite(), app;
  const up = async () => { app = await buildApp({ db, serverSecret: 'e2e-secret-e2e-secret-e2e-secret', ...o.server }); app.addHook('onRequest', async (q, r) => { const f = files[q.url.split('?')[0]]; if (f) return r.type(f[0]).send(f[1]); }); await app.listen({ port, host: '127.0.0.1' }); port = app.server.address().port; };
  await up();
  const U = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(o.args ?? [])] });
  const errors = [], frames = [], pages = [];
  async function page(name, p = {}) {
    const ctx = await browser.newContext({ permissions: p.permissions ?? ['camera', 'microphone', 'clipboard-read', 'clipboard-write'], viewport: p.viewport ?? { width: 1280, height: 800 }, colorScheme: p.dark ? 'dark' : 'light', reducedMotion: p.reduced ? 'reduce' : 'no-preference', hasTouch: !!p.touch, isMobile: !!p.touch });
    await ctx.addInitScript({ path: here('./call-probe.js') }); if (p.init) await ctx.addInitScript(p.init);
    const pg = await ctx.newPage(); pg.setDefaultTimeout(45_000); pg.who = name; pages.push(pg);
    pg.on('pageerror', (e) => errors.push(name + ' ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_|404|401/.test(m.text())) errors.push(name + ' console ' + m.text()); });
    pg.on('websocket', (ws) => { if (!ws.url().endsWith('/tisch/ws')) { ws.on('framesent', (f) => frames.push(String(f.payload))); return; } ws.on('framesent', (f) => frames.push(String(f.payload))); ws.on('framereceived', (f) => frames.push(String(f.payload))); });
    return pg;
  }
  let n = 0;
  return {
    U, browser, errors, frames, pages, page, get app() { return app; },
    async user(name, contacts = [], p = {}) { const pg = await page(name, p); await pg.goto(U + '/test'); pg.email = `${name.toLowerCase()}${++n}@ordo.test`; pg.uid = await pg.evaluate((x) => boot(x), { email: pg.email, name, contacts }); if (p.dark) await pg.evaluate(() => { document.documentElement.dataset.dark = '1'; }); return pg; },
    /* Gast über echten Link: Name eintragen, anklopfen */
    async guest(name, link, p = {}) { const pg = await page(name, p); await pg.goto(link); await pg.getByLabel('Dein Name').fill(name); if (!p.stay) await pg.getByRole('button', { name: 'Anklopfen' }).click(); return pg; },
    async table(host) { await host.evaluate(() => startCall()); await host.locator('.tisch').waitFor(); return this.link(host); },
    async link(host) { await host.getByRole('button', { name: 'Einladen', exact: true }).click(); await host.getByRole('button', { name: /Link für Gäste/ }).click(); const l = await host.getByLabel('Link zum Tisch').inputValue(); await host.keyboard.press('Escape'); return l; },
    async letIn(host, name) { await host.locator('.meldung', { hasText: name }).getByRole('button', { name: 'Hereinlassen' }).click(); },
    connected: (pg, k, ms = 60_000) => pg.waitForFunction((k) => live().length === k && document.querySelectorAll('.person:not(.ich):not(.leer)').length === k, k, { timeout: ms }).then(() => true, () => false),
    async restart(gap = 0) { const c = app.close(); await sleep(300); app.server.closeAllConnections(); await c; await sleep(gap); await up(); },
    async stop() { await browser.close(); await app.close(); await db.close(); },
  };
}
export const person = (pg, name) => pg.locator('.person:not(.geht)', { has: pg.locator('.schild b', { hasText: name }) });
/** Bild und Name jeder Person, Leiste, Kopf, Meldungen: Was ragt hinaus, was liegt übereinander? */
export const messen = () => { const R = (e) => { const x = e.getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom, w: x.width }; }, ps = [...document.querySelectorAll('.person:not(.geht)')].map((e) => ({ n: e.querySelector('b').textContent, bild: R(e), name: R(e.querySelector('.schild')) })), fest = [...document.querySelectorAll('.leiste, .kopf-knoepfe, .meldung, .schirm, .zettel, .rolle:not([hidden]) .spule-bild, .knoten:not([hidden]) .knoten-bild')].map((e) => ({ n: e.getAttribute('class'), q: R(e) })), schmal = (e) => e.n === 'knoten-bild' ? { l: e.q.l + 3, r: e.q.r - 3, t: e.q.t + 3, b: e.q.b - 3 } : e.q, hit = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1, f = [];
  ps.forEach((p, i) => { for (const k of ['bild', 'name']) { const q = p[k]; if (q.l < -0.5 || q.t < -0.5 || q.r > innerWidth + 0.5 || q.b > innerHeight + 0.5) f.push(p.n + ' ' + k + ' ragt hinaus'); for (const x of fest) if (k === 'bild' && x.n === 'knoten-bild' ? Math.hypot(q.l + q.r - x.q.l - x.q.r, q.t + q.b - x.q.t - x.q.b) / 2 < (q.w + x.q.w) / 2 - 2 : hit(q, x.q)) f.push(p.n + ' ' + k + ' auf ' + x.n); for (const o of ps.slice(i + 1)) for (const m of ['bild', 'name']) if (k === 'bild' && m === 'bild' ? Math.hypot(q.l + q.r - o.bild.l - o.bild.r, q.t + q.b - o.bild.t - o.bild.b) / 2 < (q.w + o.bild.w) / 2 : hit(q, o[m])) f.push(`${p.n} ${k} auf ${o.n} ${m}`); } if (!p.n || p.name.w < 8) f.push('ohne Namen'); });
  fest.forEach((a, i) => fest.slice(i + 1).forEach((c) => { if (/knoten/.test(a.n + c.n) ? hit(schmal(a), schmal(c)) : hit(a.q, c.q)) f.push(a.n + ' auf ' + c.n); }));
  return { n: ps.length, min: Math.round(Math.min(...ps.map((p) => p.bild.w))), f }; };
