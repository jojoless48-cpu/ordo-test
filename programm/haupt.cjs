/* Unyo als Programm. Die Oberfläche liegt im Programm und läuft unter ordo://app, abgeschottet ohne Zugriff auf Node.
   Nach draußen gehen nur: der Zugang zur Tisch-Vermittlung, die Leitung dorthin, Anrufe selbst und (nach Freigabe) Modelldaten.
   Verbundene Mail- und Kalenderkonten spricht post.cjs direkt an; Zugangsdaten liegen nur im Tresor der Oberfläche. */
const { app, BrowserWindow, Menu, protocol, net, session, shell, screen, ipcMain, desktopCapturer, dialog } = require('electron');
const { join, normalize, extname, sep } = require('node:path'); const { readFile, writeFile } = require('node:fs/promises'); const { readFileSync } = require('node:fs');
const NETZ = 'https://ordo-0ca86a07.base44.app', FASSUNGEN = 'https://github.com/jojoless48-cpu/ordo-test/releases/latest', ZUGANG = /^\/api\/apps\/[a-f0-9]{24}\/actors\/Tisch\/connection-token$/, WURZEL = join(__dirname, 'app'), AUSWAHL = join(__dirname, 'auswahl');
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self' wss://actors.base44-realtime.dev http://127.0.0.1:* http://localhost:* https://huggingface.co https://*.huggingface.co https://*.hf.co; img-src 'self' blob: data:; media-src blob:; font-src 'self'; manifest-src 'self'; worker-src 'self'; frame-src 'none'; base-uri 'none'; form-action 'none'";
protocol.registerSchemesAsPrivileged([{ scheme: 'ordo', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
if (app.isPackaged) process.env.ORDO_GEPACKT = '1'; // Prüf-Zertifikate gelten nur ungepackt
if (process.env.ORDO_DATEN && !app.isPackaged) app.setPath('userData', process.env.ORDO_DATEN);
/* Der Name ist jetzt Unyo; die Daten bleiben im bisherigen Ordner „ORDO“, damit nach dem Update nichts verloren geht. */
else app.setPath('userData', join(app.getPath('appData'), 'ORDO'));
for (const x of ['disable-component-update', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(x); app.commandLine.appendSwitch('disable-features', 'MediaRouter,OptimizationHints,AutofillServerCommunication');
let fenster = null;
if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.on('second-instance', () => { if (fenster) { if (fenster.isMinimized()) fenster.restore(); fenster.focus(); } });
  app.whenReady().then(start); app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); }); app.on('activate', () => { if (!fenster) oeffne(); });
}
/* Kein Fenster darf woanders hin; Links gehen in den Browser des Systems */
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-navigate', (e, url) => { if (!url.startsWith('ordo://app/')) e.preventDefault(); }); wc.on('will-attach-webview', (e) => e.preventDefault());
  wc.setWindowOpenHandler(({ url }) => { try { const u = new URL(url); if (u.protocol === 'https:' || u.protocol === 'mailto:' || u.protocol === 'tel:') void shell.openExternal(u.href); } catch { /* keine Adresse */ } return { action: 'deny' }; });
});
const vonUns = (f) => !!f && f.url.startsWith('ordo://app/');

async function liefere(req) {
  const u = new URL(req.url); if (u.host !== 'app') return new Response(null, { status: 404 });
  if (ZUGANG.test(u.pathname)) { if (req.method !== 'POST') return new Response(null, { status: 405 }); const h = {}; for (const k of ['content-type', 'x-app-id', 'x-base44-anonymous-id']) { const v = req.headers.get(k); if (v) h[k] = v; } const body = await req.text(); if (body.length > 2000) return new Response(null, { status: 413 }); try { return await net.fetch(NETZ + u.pathname, { method: 'POST', headers: h, body, credentials: 'omit', redirect: 'error' }); } catch { return new Response(null, { status: 502 }); } }
  if (u.pathname.startsWith('/api/') || req.method !== 'GET') return new Response(null, { status: 404 });
  const p = decodeURIComponent(u.pathname), wahl = p.startsWith('/auswahl/'), dir = wahl ? AUSWAHL : WURZEL, f = normalize(join(dir, wahl ? p.slice(8) : p === '/' ? 'index.html' : p)); if (!f.startsWith(dir + sep)) return new Response(null, { status: 404 });
  try { return new Response(await readFile(f), { headers: { 'content-type': TYP[extname(f)] ?? 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-cache' } }); } catch { return new Response(null, { status: 404 }); }
}
async function start() {
  protocol.handle('ordo', liefere); const s = session.defaultSession, darf = new Set(['media', 'display-capture', 'clipboard-sanitized-write', 'fullscreen', 'screen-wake-lock', 'speaker-selection', 'persistent-storage', 'storage-access']);
  s.setPermissionRequestHandler((wc, was, ok, d) => ok(darf.has(was) && (d.requestingUrl ?? wc?.getURL() ?? '').startsWith('ordo://app'))); s.setPermissionCheckHandler((_wc, was, von) => darf.has(was) && String(von).startsWith('ordo://app'));
  s.setDisplayMediaRequestHandler(waehleBildschirm, { useSystemPicker: true }); if (process.platform !== 'darwin') { s.setSpellCheckerDictionaryDownloadURL('ordo://app/kein-woerterbuch/'); s.setSpellCheckerLanguages([]); } s.setSpellCheckerEnabled(process.platform === 'darwin'); // anderswo müsste das Wörterbuch von Google kommen
  ipcMain.on('groesse', (e, f) => { if (vonUns(e.senderFrame) && typeof f === 'number' && f >= 0.7 && f <= 1.6) e.sender.setZoomFactor(f); });
  ipcMain.handle('post', postAufruf); menue(); oeffne(); erneuern();
}
/* Neue Fassungen: beim Öffnen und alle paar Stunden nachsehen, im Hintergrund laden, beim Schließen einsetzen. Prüfsumme muss stimmen, nie rückwärts.
   Daten, Einstellungen und KI-Modell liegen im Nutzerordner und werden dabei nicht angefasst. Damit das so bleibt: appId, Name und die Adresse ordo://app NIE ändern. */
let stand = { version: app.getVersion(), neu: null, fertig: false };
const melde = () => fenster?.webContents.send('fassung', stand);
function erneuern() {
  ipcMain.handle('fassung', (e) => (vonUns(e.senderFrame) ? stand : null));
  ipcMain.on('neustart', (e) => { if (!vonUns(e.senderFrame) || !stand.neu) return; if (!stand.fertig) { void shell.openExternal(FASSUNGEN); return; } const { autoUpdater } = require('electron-updater'); void fenster?.webContents.executeJavaScript('window.dispatchEvent(new Event("ordo-ende")); new Promise((r) => setTimeout(r, 350))').catch(() => {}).finally(() => autoUpdater.quitAndInstall(true, true)); });
  if (!app.isPackaged) return; const { autoUpdater: u } = require('electron-updater'), mac = process.platform === 'darwin'; // Mac setzt nur unterschriebene Programme selbst ein: dort nur Bescheid sagen
  u.logger = null; u.autoDownload = !mac; u.autoInstallOnAppQuit = !mac; u.allowDowngrade = false; u.allowPrerelease = false;
  u.on('update-available', (i) => { stand = { ...stand, neu: String(i.version).slice(0, 20) }; if (mac) melde(); }); u.on('update-downloaded', (i) => { stand = { ...stand, neu: String(i.version).slice(0, 20), fertig: true }; melde(); }); u.on('error', () => { /* offline oder noch keine Fassung: beim nächsten Mal */ });
  const sieh = () => { if (!stand.fertig) void u.checkForUpdates().catch(() => {}); }; setTimeout(sieh, 4000); setInterval(sieh, 4 * 3600_000);
}
/* Post: nur diese Aufrufe, nur aus unserem Fenster. Fehler gehen als Kürzel zurück, nie mit Inhalten. */
const ERLAUBT = new Set(['erkenne', 'pruefe', 'hole', 'gelesen', 'sende', 'kalender', 'kontakte', 'kontakteHin', 'anhang']);
async function postAufruf(e, was, args) {
  if (!vonUns(e.senderFrame) || !fenster || e.sender !== fenster.webContents || !ERLAUBT.has(was) || !Array.isArray(args)) return { fehler: 'netz' };
  try {
    const wert = await require('./post.cjs')[was](...args); if (was !== 'anhang') return { wert };
    const name = String(wert.n).replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/^\.+/, '').slice(0, 150) || 'Anhang', r = await dialog.showSaveDialog(fenster, { defaultPath: join(app.getPath('downloads'), name) }); if (r.canceled || !r.filePath) return { wert: false }; await writeFile(r.filePath, wert.daten); return { wert: true };
  } catch (x) { return { fehler: typeof x?.code === 'string' && /^[a-z]{3,12}$/.test(x.code) ? x.code : 'netz' }; }
}
/* Größe und Ort des Fensters merken */
const LAGE = () => join(app.getPath('userData'), 'fenster.json');
function oeffne() {
  let l = {}; try { l = JSON.parse(readFileSync(LAGE(), 'utf8')); } catch { /* erstes Mal */ }
  const passt = Number.isFinite(l.x) && screen.getAllDisplays().some(({ workArea: a }) => l.x < a.x + a.width - 80 && l.x + l.width > a.x + 80 && l.y >= a.y - 10 && l.y < a.y + a.height - 80);
  fenster = new BrowserWindow({ width: l.width || 1320, height: l.height || 860, ...(passt ? { x: l.x, y: l.y } : {}), minWidth: 420, minHeight: 520, show: false, title: 'Unyo', backgroundColor: '#EEF0F1', autoHideMenuBar: true, icon: process.platform === 'linux' ? join(WURZEL, 'zeichen-512.png') : undefined, webPreferences: { preload: join(__dirname, 'bruecke.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: process.platform === 'darwin' } });
  if (l.maximiert) fenster.maximize(); fenster.once('ready-to-show', () => fenster.show()); let t; const merk = () => { clearTimeout(t); t = setTimeout(() => { if (fenster) void writeFile(LAGE(), JSON.stringify({ ...fenster.getNormalBounds(), maximiert: fenster.isMaximized() })).catch(() => {}); }, 400); };
  for (const e of ['resize', 'move', 'maximize', 'unmaximize']) fenster.on(e, merk); fenster.on('closed', () => { fenster = null; });
  fenster.webContents.on('will-prevent-unload', (e) => e.preventDefault()); /* Der Tresor schreibt beim Schließen zu Ende (siehe unten) */
  fenster.webContents.on('context-menu', (_e, p) => { const m = [...p.dictionarySuggestions.slice(0, 5).map((w) => ({ label: w, click: () => fenster.webContents.replaceMisspelling(w) })), ...(p.dictionarySuggestions.length ? [{ type: 'separator' }] : []), ...(p.isEditable ? [{ role: 'cut', label: 'Ausschneiden' }] : []), ...(p.selectionText || p.isEditable ? [{ role: 'copy', label: 'Kopieren' }] : []), ...(p.isEditable ? [{ role: 'paste', label: 'Einfügen' }] : [])]; if (m.length) Menu.buildFromTemplate(m).popup({ window: fenster }); });
  let bereit = false; fenster.on('close', (e) => { if (bereit) return; e.preventDefault(); bereit = true; void fenster.webContents.executeJavaScript('window.dispatchEvent(new Event("ordo-ende")); new Promise((r) => setTimeout(r, 350))').catch(() => {}).finally(() => fenster?.close()); });
  void fenster.loadURL('ordo://app/');
}
/* Bildschirm teilen: eigene kleine Auswahl, wo das System keine hat */
async function waehleBildschirm(req, antwort) {
  if (!vonUns(req.frame) || !fenster) { antwort({}); return; }
  const q = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 200 } }).catch(() => []); if (!q.length) { antwort({}); return; }
  const w = new BrowserWindow({ parent: fenster, modal: true, width: 760, height: 560, resizable: false, minimizable: false, title: 'Was willst du zeigen?', backgroundColor: '#EEF0F1', autoHideMenuBar: true, webPreferences: { preload: join(__dirname, 'bruecke.cjs'), sandbox: true, contextIsolation: true } });
  let wahl = null; const nimm = (e, id) => { if (e.sender === w.webContents) { wahl = q.find((s) => s.id === id) ?? null; w.close(); } }, gib = (e) => e.sender === w.webContents ? q.map((s) => ({ id: s.id, name: s.name, bild: s.thumbnail.toDataURL(), ganz: s.id.startsWith('screen') })) : [];
  ipcMain.on('gewaehlt', nimm); ipcMain.handle('quellen', gib); w.on('closed', () => { ipcMain.off('gewaehlt', nimm); ipcMain.removeHandler('quellen'); antwort(wahl ? { video: wahl } : {}); }); void w.loadURL('ordo://app/auswahl/index.html');
}
function menue() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: 'Unyo', submenu: [{ role: 'about', label: 'Über Unyo' }, { type: 'separator' }, { role: 'hide', label: 'Unyo ausblenden' }, { role: 'hideOthers', label: 'Andere ausblenden' }, { type: 'separator' }, { role: 'quit', label: 'Unyo beenden' }] }] : []),
    { label: 'Bearbeiten', submenu: [{ role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einfügen' }, { role: 'selectAll', label: 'Alles auswählen' }] },
    { label: 'Fenster', submenu: [{ role: 'togglefullscreen', label: 'Vollbild' }, { role: 'minimize', label: 'Verkleinern' }, { role: 'close', label: 'Schließen' }, ...(app.isPackaged ? [] : [{ role: 'toggleDevTools', label: 'Entwickler' }])] },
    { label: 'Hilfe', submenu: [{ label: `Fassung ${app.getVersion()}`, enabled: false }, { label: 'Nach neuer Fassung sehen', click: () => void shell.openExternal(FASSUNGEN) }, { label: 'Unyo Meet im Browser', click: () => void shell.openExternal(NETZ + '/meet') }] },
  ]));
}
