/* ORDO Web-App: Anmeldung, Wiederherstellung, dann die ORDO-Oberfläche mit Ende-zu-Ende-verschlüsseltem Sync. */
import { OrdoClient, OrdoError, SpaceSync } from '../../client/src/client.js';
import { split, join, type Piece } from './bridge.js';
import { Calls } from './calls.js';
import { installConnect } from './connect.js';
let calls: Calls | null = null;
async function onEvent(ev: { type: string; space?: string; version?: number }) { calls?.route(ev); if (ev.type === 'changed') await pullRemote(false, ev.version); }

declare global { interface Window { ORDO_SCRIPTS: string[]; S: Record<string, unknown>; [k: string]: unknown } }

const API = location.origin;
const client = new OrdoClient(API, { device: navigator.userAgent.includes('Mobile') ? 'Handy (Browser)' : 'Computer (Browser)' });
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/* ---------- Sitzung im Gerät (IndexedDB, Schlüssel nicht exportierbar) ---------- */
function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((res, rej) => {
    const o = indexedDB.open('ordo', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('kv');
    o.onerror = () => rej(o.error);
    o.onsuccess = () => { const tx = o.result.transaction('kv', mode); const r = fn(tx.objectStore('kv')); r.onsuccess = () => res(r.result as T); r.onerror = () => rej(r.error); };
  });
}
const saveSession = () => idb('readwrite', (s) => s.put(client.exportSession(), 'session'));
const loadSession = () => idb<ReturnType<OrdoClient['exportSession']> | undefined>('readonly', (s) => s.get('session'));
const dropSession = () => idb('readwrite', (s) => s.delete('session'));

/* ---------- Anmeldemaske ---------- */
const MSG: Record<string, string> = {
  wrong_login: 'E-Mail oder Passwort stimmt nicht.', too_many_attempts: 'Zu viele Versuche. Bitte in 15 Minuten wieder.',
  email_taken: 'Zu dieser E-Mail gibt es schon ein Konto.', password_too_short: 'Das Passwort braucht mindestens 10 Zeichen.',
  wrong_recovery: 'Der Wiederherstellungsschlüssel stimmt nicht.', bad_request: 'Bitte die Eingaben prüfen.',
};
const errText = (e: unknown) => e instanceof OrdoError ? (MSG[e.code] ?? 'Etwas ist schiefgelaufen (' + e.code + ').') : (e instanceof TypeError ? 'Keine Verbindung zum Server.' : (e as Error).message);

function gate(mode: 'login' | 'register' | 'recover', msg = '') {
  const box = $('#ordoGate');
  const f = (name: string, label: string, type = 'text', ac = '') => `<label class="og-f">${label}<input name="${name}" type="${type}" ${ac ? `autocomplete="${ac}"` : ''} required></label>`;
  box.innerHTML = `<div class="og-box" role="dialog" aria-modal="true" aria-labelledby="ogT"><p class="og-logo">ordo</p>
    <h1 id="ogT">${mode === 'login' ? 'Anmelden' : mode === 'register' ? 'Konto erstellen' : 'Passwort vergessen'}</h1>
    <p class="og-m">${mode === 'recover' ? 'Mit deinem Wiederherstellungsschlüssel setzt du ein neues Passwort. Deine Daten bleiben erhalten.' : 'Alles wird auf deinem Gerät verschlüsselt. Niemand sonst kann es lesen, auch ORDO nicht.'}</p>
    <form id="ogForm">${mode === 'register' ? f('name', 'Name', 'text', 'name') : ''}${f('email', 'E-Mail', 'email', 'email')}
    ${mode === 'recover' ? f('rec', 'Wiederherstellungsschlüssel') : ''}
    ${f('pw', mode === 'login' ? 'Passwort' : 'Neues Passwort (mind. 10 Zeichen)', 'password', mode === 'login' ? 'current-password' : 'new-password')}
    <p class="og-err" id="ogErr" role="alert">${esc(msg)}</p><button type="submit" class="og-go">${mode === 'login' ? 'Anmelden' : mode === 'register' ? 'Konto erstellen' : 'Neues Passwort setzen'}</button></form>
    <div class="og-alt">${mode !== 'login' ? '<button type="button" data-og="login">Anmelden</button>' : ''}${mode !== 'register' ? '<button type="button" data-og="register">Konto erstellen</button>' : ''}${mode !== 'recover' ? '<button type="button" data-og="recover">Passwort vergessen</button>' : ''}</div></div>`;
  box.hidden = false;
  box.querySelectorAll<HTMLButtonElement>('[data-og]').forEach((b) => b.onclick = () => gate(b.dataset.og as 'login'));
  (box.querySelector('input') as HTMLInputElement).focus();
  ($('#ogForm') as HTMLFormElement).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target as HTMLFormElement), v = (k: string) => String(fd.get(k) ?? '').trim();
    const go = box.querySelector('.og-go') as HTMLButtonElement; go.disabled = true; go.textContent = 'Einen Moment …';
    try {
      if (mode === 'login') await client.login(v('email'), String(fd.get('pw')));
      if (mode === 'recover') await client.recover(v('email'), v('rec'), String(fd.get('pw')));
      if (mode === 'register') { const { recoveryKey } = await client.register(v('email'), String(fd.get('pw')), v('name')); await saveSession(); return showRecovery(recoveryKey); }
      await saveSession(); box.hidden = true; await start();
    } catch (err) { $('#ogErr').textContent = errText(err); go.disabled = false; go.textContent = mode === 'login' ? 'Anmelden' : mode === 'register' ? 'Konto erstellen' : 'Neues Passwort setzen'; }
  };
}
function showRecovery(key: string) {
  const box = $('#ogGateInner') ?? $('#ordoGate');
  box.innerHTML = `<div class="og-box" role="dialog" aria-modal="true" aria-labelledby="ogT"><p class="og-logo">ordo</p><h1 id="ogT">Dein Wiederherstellungsschlüssel</h1>
    <p class="og-m">Schreib ihn auf und bewahre ihn sicher auf. Ohne ihn sind deine Daten weg, wenn du dein Passwort vergisst. ORDO kann ihn nicht wiederherstellen.</p>
    <p class="og-key" id="ogKey">${esc(key)}</p>
    <button type="button" class="og-copy" id="ogCopy">Kopieren</button>
    <label class="og-chk"><input type="checkbox" id="ogOk"> Ich habe den Schlüssel sicher notiert.</label>
    <button type="button" class="og-go" id="ogNext" disabled>Weiter</button></div>`;
  $('#ogCopy').onclick = () => navigator.clipboard?.writeText(key).then(() => { $('#ogCopy').textContent = 'Kopiert'; }, () => {});
  ($('#ogOk') as HTMLInputElement).onchange = (e) => { ($('#ogNext') as HTMLButtonElement).disabled = !(e.target as HTMLInputElement).checked; };
  $('#ogNext').onclick = async () => { $('#ordoGate').hidden = true; await start(); };
}

/* ---------- ORDO starten ---------- */
let sync: SpaceSync<Piece>, lastSent = new Map<string, string>(), status: HTMLElement;
const setStatus = (t: string, ok: boolean) => { status.textContent = t; status.dataset.ok = String(ok); };

async function start() {
  status = document.createElement('div'); status.className = 'og-status'; status.setAttribute('role', 'status'); document.body.appendChild(status);
  const key = 'ordo-real@' + client.userId;
  let online = true;
  try {
    const sp = await client.personalSpace();
    sync = new SpaceSync<Piece>(client, sp.id);
    await sync.pull();
    const pieces = sync.list().map((i) => i.data!).filter(Boolean);
    if (pieces.length) localStorage.setItem(key, JSON.stringify(join(pieces)));
    setStatus('Synchronisiert', true);
  } catch (e) {
    if (e instanceof OrdoError && e.status === 401) { await dropSession(); return gate('login', 'Bitte neu anmelden.'); }
    online = false; setStatus('Offline – Änderungen bleiben auf diesem Gerät', false);
  }
  await loadOrdo(key);
  calls = new Calls(client);
  calls.hookUi();
  installConnect(location.origin, () => client.token ?? '');
  hookUi();
  // Was der Server schon hat, gilt als gesendet; alles andere (neues Konto, Offline-Änderungen) wird jetzt hochgeladen
  lastSent = serverState();
  if (!online) return retryLater();
  await push();
  client.connect(onEvent);
}

function loadOrdo(key: string): Promise<void> {
  return new Promise((done) => {
    const list = window.ORDO_SCRIPTS;
    const next = (i: number) => {
      if (i >= list.length) return done();
      const s = document.createElement('script'); s.src = list[i]!; s.async = false;
      s.onload = () => { if (list[i]!.endsWith('/core.js')) { (window as unknown as { KEY: string }).KEY = key; emptySeed(); } next(i + 1); };
      s.onerror = () => { setStatus('Ein Teil der App konnte nicht geladen werden.', false); next(i + 1); };
      document.body.appendChild(s);
    };
    next(0);
  });
}

function serverState() { const m = new Map<string, string>(); if (sync) for (const i of sync.list()) m.set(i.id, JSON.stringify(i.data)); return m; }
async function snapshot() { const m = new Map<string, string>(); for (const [id, p] of await split(window.S)) m.set(id, JSON.stringify(p)); return m; }

/* Lokale Änderungen hochladen: nur was sich wirklich geändert hat */
let pushing = false, again = false, pushT: ReturnType<typeof setTimeout> | undefined;
function schedulePush() { clearTimeout(pushT); pushT = setTimeout(() => void push(), 700); }
async function push(): Promise<void> {
  if (!sync) return;
  if (pushing) { again = true; return; }
  pushing = true;
  try {
    const now = await split(window.S), changes: { id: string; baseVersion: number; data?: Piece; deleted?: boolean }[] = [];
    for (const [id, p] of now) { const j = JSON.stringify(p); if (lastSent.get(id) !== j) changes.push({ id, baseVersion: sync.items.get(id)?.version ?? 0, data: p }); }
    for (const id of lastSent.keys()) if (!now.has(id) && sync.items.get(id) && !sync.items.get(id)!.deleted) changes.push({ id, baseVersion: sync.items.get(id)!.version, deleted: true });
    let conflict = false;
    for (let i = 0; i < changes.length; i += 400) {
      const part = changes.slice(i, i + 400);
      const r = await client.push(sync.spaceId, part);
      for (const a of r.accepted) { const c = part.find((x) => x.id === a.id)!; sync.items.set(a.id, { id: a.id, version: a.version, deleted: !!c.deleted, data: c.data ?? null, updatedBy: client.userId!, updatedAt: Date.now() }); }
      if (r.conflicts.length) conflict = true;
    }
    lastSent = new Map([...now].map(([id, p]) => [id, JSON.stringify(p)]));
    sync.version = Math.max(sync.version, ...[...sync.items.values()].map((i) => i.version));
    if (conflict) { pushing = false; await pullRemote(true); pushing = true; (window.toast as ((t: string) => void) | undefined)?.('Ein anderes Gerät hat dasselbe geändert. Der neuere Stand wurde übernommen.'); }
    setStatus('Synchronisiert', true);
  } catch (e) {
    if (e instanceof OrdoError && e.status === 401) { setStatus('Abgemeldet – bitte neu anmelden', false); await dropSession(); gate('login', 'Deine Sitzung ist abgelaufen.'); }
    else { setStatus('Offline – Änderungen bleiben auf diesem Gerät', false); retryLater(); }
  } finally { pushing = false; if (again) { again = false; schedulePush(); } }
}
let retryT: ReturnType<typeof setTimeout> | undefined;
function retryLater() {
  clearTimeout(retryT);
  retryT = setTimeout(async () => {
    try {
      if (!sync) { const sp = await client.personalSpace(); sync = new SpaceSync<Piece>(client, sp.id); }
      await sync.pull(); if (!lastSent.size) lastSent = serverState(); await push();
      client.connect(onEvent);
    } catch { retryLater(); }
  }, 10_000);
}

/* Änderungen anderer Geräte übernehmen: erst eigene offene Änderungen senden, dann nur die geänderten Teile ersetzen */
let pulling = false;
async function pullRemote(force = false, evVersion?: number) {
  if (!sync || pulling) return;
  if (!force && evVersion !== undefined && evVersion <= sync.version) return; // eigene Änderung
  pulling = true;
  try {
    if (pushT) { clearTimeout(pushT); pushT = undefined; await push(); }
    const got = await sync.pull();
    if (!got.length && !force) return;
    const local = await split(window.S);
    for (const it of got) { if (it.deleted || !it.data) local.delete(it.id); else local.set(it.id, it.data); }
    const fresh = join(local.values());
    const S = window.S;
    for (const k of Object.keys(S)) if (!(k in fresh)) delete S[k];
    Object.assign(S, fresh);
    lastSent = await snapshot();
    try { localStorage.setItem('ordo-real@' + client.userId, JSON.stringify(S)); } catch { /* Speicher voll */ }
    (window.render as (() => void) | undefined)?.();
    (window.rerenderApps as (() => void) | undefined)?.();
    setStatus('Synchronisiert', true);
  } finally { pulling = false; }
}

function hookUi() {
  const w = window as unknown as { save: (n?: boolean) => void };
  const orig = w.save;
  w.save = function (n?: boolean) { orig(n); schedulePush(); };
  const m = document.querySelector('#meMenu');
  if (m) {
    m.insertAdjacentHTML('afterbegin', `<div class="og-me"><b>${esc(client.name)}</b><small>${esc(client.email)} · verschlüsselt</small></div><button type="button" data-ogm="people">Personen &amp; Anrufe …</button><button type="button" data-ogm="pw">Passwort ändern …</button><button type="button" data-ogm="out">Abmelden</button><hr>`);
    m.addEventListener('click', async (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ogm]'); if (!b) return;
      e.stopPropagation(); (m as HTMLElement).hidden = true;
      if (b.dataset.ogm === 'people') void calls?.people();
      if (b.dataset.ogm === 'out') { await calls?.end(); await push(); await client.logout().catch(() => {}); await dropSession(); location.reload(); }
      if (b.dataset.ogm === 'pw') changePw();
    }, true);
  }
  window.addEventListener('beforeunload', () => { if (pushT) void push(); });
}
function changePw() {
  const box = $('#ordoGate'); box.hidden = false;
  box.innerHTML = `<div class="og-box" role="dialog" aria-modal="true" aria-labelledby="ogT"><h1 id="ogT">Passwort ändern</h1><form id="ogPw"><label class="og-f">Altes Passwort<input name="o" type="password" autocomplete="current-password" required></label><label class="og-f">Neues Passwort (mind. 10 Zeichen)<input name="n" type="password" autocomplete="new-password" required></label><p class="og-err" id="ogErr" role="alert"></p><button class="og-go" type="submit">Ändern</button></form><div class="og-alt"><button type="button" id="ogCancel">Abbrechen</button></div></div>`;
  $('#ogCancel').onclick = () => { box.hidden = true; };
  ($('#ogPw') as HTMLFormElement).onsubmit = async (e) => {
    e.preventDefault(); const fd = new FormData(e.target as HTMLFormElement);
    try { await client.changePassword(String(fd.get('o')), String(fd.get('n'))); box.hidden = true; (window.toast as (t: string) => void)('Passwort geändert. Andere Geräte wurden abgemeldet.'); }
    catch (err) { $('#ogErr').textContent = errText(err); }
  };
}

/* ---------- Einstieg ---------- */
(async () => {
  const gateEl = document.createElement('div'); gateEl.id = 'ordoGate'; gateEl.className = 'og'; gateEl.hidden = true; document.body.appendChild(gateEl);
  const s = await loadSession().catch(() => undefined);
  if (s) { client.restoreSession(s); await start(); }
  else gate('login');
})();

/* Echte Konten starten leer: keine Beispiel-Kontakte, -Mails, -Termine oder simulierten Verbindungen.
   Übrig bleiben nur die Grundeinstellungen und zwei leere Start-Widgets (Heute, Aufgaben). */
function emptySeed() {
  const w = window as unknown as { seed: () => Record<string, unknown> };
  const orig = w.seed;
  if (typeof orig !== 'function') return;
  w.seed = () => {
    const s = orig();
    for (const [k, v] of Object.entries(s)) if (Array.isArray(v)) s[k] = [];
    const items = (orig().items as { type: string; tasks?: unknown[] }[]).filter((i) => i.type === 'today' || i.type === 'tasks');
    for (const i of items) if (i.type === 'tasks') i.tasks = [];
    s.items = items;
    /* Apps, die sich sonst beim ersten Öffnen mit Beispielen füllen, starten ebenfalls leer */
    for (const k of ['mail', 'calls', 'chats', 'files', 'events', 'contacts', 'reminders']) s[k] = [];
    const day = new Date().toISOString().slice(0, 10);
    s.accounts = [{ id: 'c0', cat: 'kontakte', prov: 'ordo', label: 'ORDO', on: true, at: day }, { id: 't0', cat: 'telefon', prov: 'ordo', label: 'ORDO-Anrufe', on: true, at: day }, { id: 'd0', cat: 'dateien', prov: 'ordo', label: 'ORDO-Dateien', on: true, at: day }];
    s.real = true;
    return s;
  };
}
