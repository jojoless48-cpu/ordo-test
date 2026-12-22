/* ORDO: Eintritt, dann verbindet diese Datei Speicher, Tresor, Abgleich und Oberfläche. */
import { createAssistant, STANDARD_ADRESSE } from '../../ai/index.js';
import { OrdoClient } from '../../client/src/client.js';
import { mountCall } from './call/index.js';
import { dayOf } from './core/calendar.js';
import type { Day, Settings } from './core/model.js';
import type { Ui } from './core/ports.js';
import { Store } from './core/store.js';
import { CURSOR, Sync, type SyncState } from './core/sync.js';
import { openIdb, ownTab, type Db } from './core/vault.js';
import type { App, View } from './ui/app.js';
import { CalendarView } from './ui/calendar-view.js';
import { ContactsView } from './ui/contacts.js';
import { confirmBox, dialog, h, icon, typing } from './ui/dom.js';
import { busyTab, entry, type Opened } from './ui/entry.js';
import { eventSheet } from './ui/event-sheet.js';
import { makeGate } from './ui/gate.js';
import { Line } from './ui/line.js';
import { passwordField, passwordWords } from './ui/password.js';
import { SettingsView, wipeQuestion } from './ui/settings.js';
import { Shell } from './ui/shell.js';
import { Surface } from './ui/surface.js';
import { Thread } from './ui/thread.js';
import { freieTische } from './core/ort.js';
import { pruefe } from './core/pruefe.js';

const IDLE = 15 * 60_000, DARK = 'ordo-dunkel';
const base = new URL('.', location.href).href.replace(/\/$/, '');
const host = document.getElementById('ordo')!;

function theme(d: Settings['dark']): void {
  try { localStorage.setItem(DARK, d); } catch { /* nur Bequemlichkeit */ }
  const dark = d === 'an' || (d === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.dark = dark ? '1' : '0';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--grund').trim());
}
const early = () => { try { return (localStorage.getItem(DARK) as Settings['dark'] | null) ?? 'auto'; } catch { return 'auto' as const; } };
theme(early()); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => theme(early()));

const hasServer = async () => { try { const r = await fetch(base + '/api/health', { signal: AbortSignal.timeout(2500), cache: 'no-store' }); return r.ok && ((await r.json()) as { ok?: boolean }).ok === true; } catch { return false; } };

async function boot(): Promise<void> {
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) { host.append(h('main', { class: 'eintritt' }, h('h1', {}, 'So geht es hier nicht'), h('p', {}, 'ORDO braucht eine sichere Verbindung (https) oder die Adresse 127.0.0.1, und einen Browser, der Daten auf dem Gerät speichern darf.'))); return; }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') void navigator.serviceWorker.register('./sw.js').catch(() => {});
  const db = await openIdb(); let away: (() => void) | null = null;
  ownTab({ busy: (take) => { away = busyTab(host, take); }, got: () => { away?.(); void open(db); }, leave: async () => { await leaveTab(); setTimeout(() => location.reload(), 50); } });
}
let leaveTab: () => Promise<void> = async () => {};

async function open(db: Db): Promise<void> {
  const [meta, server] = await Promise.all([db.meta(), hasServer()]), hooks = { trust: () => {} };
  const o = await entry(host, { db, meta, server, client: () => new OrdoClient(base, { device: deviceName(), onTrustChange: () => hooks.trust() }) });
  start(o, hooks);
}
const deviceName = () => { const u = navigator.userAgent; return (/iPhone|iPad/.exec(u)?.[0] ?? (/Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Computer')) + ', Browser'; };

function start(o: Opened, hooks: { trust: () => void }): void {
  const store = new Store(), { vault, recs } = o; let password = o.password;
  store.load([...recs].filter(([, r]) => r.e).flatMap(([id, r]) => { const e = pruefe(r.e); return e && e.id === id ? [{ id, e }] : []; }));
  const defaults: Settings = { k: 'settings', id: 'settings', created: Date.now(), name: o.name, dark: 'auto', ai: { on: false, url: STANDARD_ADRESSE, model: '' } };
  let undoing = '';

  const shell = new Shell(host, (v) => arrive(v)), gate = makeGate(store);
  const ui: Ui = {
    toast: (t, a) => shell.toast(t, a),
    show: (t) => { want = t; shell.go(t.view); },
    focus: (id) => {
      const e = store.entities().find((x) => x.id === id); if (!e) return;
      if (e.k === 'event') { ui.show({ view: 'kalender', day: e.day < app.today() && e.repeat ? app.today() : e.day }); return; } if (e.k === 'contact') { ui.show({ view: 'kontakte', id }); return; }
      shell.go('flaeche', false); surface.focus(id);
    },
    startCall: (id) => { surface.commit(); void call.start(id); },
  };
  const app: App = {
    store, ui, gate, vault, account: null, now: () => new Date(), today: () => dayOf(new Date()),
    settings: () => store.get('settings', 'settings') ?? defaults,
    set: (p) => { store.quiet({ ...app.settings(), ...p }); if (p.dark) theme(p.dark); },
    openEvent: (e, day) => { surface.commit(); eventSheet(app, e, day); }, newEvent: ({ day, ...p }) => { surface.commit(); eventSheet(app, null, day, p); },
    undo: () => { surface.commit(); undoing = store.undo() ?? ''; if (!undoing) shell.toast('Nichts mehr rückgängig zu machen.'); }, redo: () => { store.redo(); },
    lock,
  };

  /* ---------- Speichern: Tresor direkt oder Abgleich mit Merker für noch nicht Gesendetes ---------- */
  vault.onTrouble = (bad) => { trouble = bad; status(); if (bad) shell.toast('Speichern klappt gerade nicht. Ist auf dem Gerät noch Platz? ORDO versucht es weiter.'); };
  let trouble = false, state: SyncState | null = null;
  if (o.account && o.client) {
    const c = o.client, email = o.account.email; let logging: Promise<void> | null = null, trustT = 0;
    hooks.trust = () => { clearTimeout(trustT); trustT = window.setTimeout(() => void vault.write([['~vertrauen', c.exportTrust()]]), 400); };
    /* Nach dem Entsperren ist der Tresor schon offen; die Anmeldung beim Server läuft nach, sobald er erreichbar ist */
    const ready = async () => { if (c.token || !password) return; await (logging ??= c.login(email, password).then(() => { password = ''; }).finally(() => { logging = null; })); };
    const sync = new Sync({
      client: { pull: async (s, n) => { await ready(); return c.pull(s, n); }, push: (s, x) => c.push(s, x), connect: (f) => c.connect(f) }, spaceId: o.account.spaceId, store, recs, cursor: (o.hidden.get(CURSOR) as { v: number } | undefined)?.v ?? 0,
      write: (e) => vault.write(e), onNotice: (t, id) => shell.toast(t, id && { label: 'Zeigen', run: () => ui.focus(id) } || undefined), onEvent: (e) => call.onEvent?.(e as never),
      onState: (s) => { state = s; status(); if (s === 'abgemeldet') void again(); if (s === 'angehalten') shell.toast('Der Server zeigt einen Stand, der nicht stimmen kann. Der Abgleich ist angehalten, hier ist alles da.'); },
    });
    app.account = { client: c, sync, email }; setTimeout(() => void sync.now(), password ? 700 : 0); addEventListener('online', () => void sync.now());
  } else store.onChange((cs) => void vault.write(cs.map((c) => [c.id, c.after && { e: c.after }] as const)));
  if (!store.get('settings', 'settings')) store.quiet(defaults); theme(app.settings().dark);

  /* ---------- Oberfläche ---------- */
  const surface = new Surface(shell.stage, app), thread = new Thread(shell.stage, app); surface.thread = thread;
  const ai = createAssistant({ store, ui }), plus = plusMenu(), line = new Line(app, ai, plus); shell.top.append(line.el);
  const calendar = new CalendarView(app), contacts = new ContactsView(app), settings = new SettingsView(app, ai, leave);
  shell.inner('kalender').append(calendar.el); shell.inner('kontakte').append(contacts.el); shell.inner('einstellungen').append(settings.el);
  const callRoot = h('div', { class: 'anruf' }); host.append(callRoot);
  const call = mountCall(callRoot, { client: o.client, store, gate, ui, me: { get name() { return app.settings().name || 'Ich'; } }, server: o.client ? { base, token: () => o.client!.token ?? '' } : null });
  const note = h('button', { class: 'zustand', hidden: true, onclick: () => { if (state === 'abgemeldet') void again(); else void app.account?.sync.now(); } }); shell.root.append(note);
  function status(): void { const t = trouble ? 'Nicht gespeichert' : state === 'offline' ? `Offline${app.account?.sync.pending ? ', wird nachgeholt' : ''}` : state === 'abgemeldet' ? 'Neu anmelden' : state === 'angehalten' ? 'Abgleich angehalten' : ''; note.textContent = t; note.hidden = !t; }

  let want: Parameters<Ui['show']>[0] | null = null;
  function arrive(v: View): void { surface.commit(); if (v === 'kalender') calendar.show(want?.view === 'kalender' ? want.day : undefined); if (v === 'kontakte') contacts.show(want?.view === 'kontakte' ? want.id : undefined); if (v === 'einstellungen') settings.render(); want = null; }
  let queued = false;
  store.onChange((cs) => {
    if (cs.some((c) => { const k = (c.after ?? c.before)?.k; return k === 'event' || k === 'task' || k === 'contact'; }) && !queued) { queued = true; queueMicrotask(() => { queued = false; thread.refresh(); if (shell.view === 'kalender') calendar.render(); if (shell.view === 'kontakte') contacts.render(); }); }
    const s = cs.find((c) => c.id === 'settings')?.after; if (s?.k === 'settings') theme(s.dark);
  });
  if (o.broken) shell.toast(`${o.broken} ${o.broken === 1 ? 'Eintrag war' : 'Einträge waren'} beschädigt und ${o.broken === 1 ? 'lässt' : 'lassen'} sich nicht öffnen.`);
  surface.el.focus({ preventScroll: true });

  /* ---------- Zeit: einmal je Minute, sonst Ruhe ---------- */
  let today: Day = app.today(); shell.setDay(String(+today.slice(8)));
  const tick = () => { const d = app.today(); if (d !== today) { today = d; shell.setDay(String(+d.slice(8))); surface.newDay(); if (shell.view === 'kalender') calendar.render(); } thread.refresh(); if (shell.view === 'kalender') calendar.tick(); setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50); };
  setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);

  /* ---------- Plus ---------- */
  function plusMenu(): HTMLElement {
    const items: [string, string, () => void][] = [['Notiz', 'N', () => { shell.go('flaeche', false); surface.add('note'); }], ['Liste', 'L', () => { shell.go('flaeche', false); surface.add('list'); }], ['Termin', 'T', () => app.newEvent({ day: app.today() })], ...(o.client || freieTische ? [['Anruf', 'A', () => ui.startCall()] as [string, string, () => void]] : []), ['Kontakt', '', () => { shell.go('kontakte', false); contacts.add(); }]];
    const menu = h('div', { class: 'menue', role: 'menu', hidden: true }, ...items.map(([l, k, f]) => h('button', { role: 'menuitem', onclick: () => { shut(); f(); } }, l, k ? h('kbd', { 'aria-hidden': 'true' }, k) : null))), b = h('button', { class: 'plus', 'aria-label': 'Neu', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => (menu.hidden ? openIt() : shut()) }, icon('plus', 22)), box = h('div', { class: 'neu-knopf' }, b, menu);
    const shut = () => { menu.hidden = true; b.setAttribute('aria-expanded', 'false'); }, openIt = () => { menu.hidden = false; b.setAttribute('aria-expanded', 'true'); menu.querySelector('button')!.focus(); };
    box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget as Node)) shut(); });
    box.addEventListener('keydown', (e) => { if (menu.hidden) return; const bs = [...menu.querySelectorAll('button')], i = bs.indexOf(document.activeElement as HTMLButtonElement); if (e.key === 'Escape') { e.stopPropagation(); shut(); b.focus(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]!.focus(); } });
    return box;
  }

  /* ---------- Tasten ---------- */
  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || document.documentElement.dataset.anruf) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'k') { e.preventDefault(); line.focus(); return; }
    if (typing(e.target)) return;
    if (mod && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) app.redo(); else app.undo(); return; }
    if (mod || e.altKey || e.isComposing) return;
    const f: Record<string, () => void> = { n: () => { shell.go('flaeche', false); surface.add('note'); }, l: () => { shell.go('flaeche', false); surface.add('list'); }, t: () => app.newEvent({ day: app.today() }), a: () => { if (o.client || freieTische) ui.startCall(); }, k: () => shell.toggle('kalender'), p: () => shell.toggle('kontakte'), f: () => shell.go('flaeche') };
    if (f[k]) { e.preventDefault(); f[k]!(); } else if (shell.view === 'flaeche' && surface.zoomKey(e.key)) e.preventDefault();
  });

  /* ---------- Sperren, Abmelden ---------- */
  let last = Date.now(); const alive = () => { if (Date.now() - last > IDLE) return; last = Date.now(); };
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(t, alive, { passive: true, capture: true });
  const idle = () => { if (document.documentElement.dataset.anruf) last = Date.now(); if (Date.now() - last >= IDLE) void lock(); else setTimeout(idle, Math.min(30_000, IDLE - (Date.now() - last) + 100)); }; setTimeout(idle, 30_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { surface.commit(); void vault.flush(); } else if (Date.now() - last >= IDLE && !document.documentElement.dataset.anruf) void lock(); });
  addEventListener('beforeunload', (e) => { surface.commit(); if (vault.unsaved) e.preventDefault(); });
  async function shutDown(): Promise<void> { surface.commit(); call.destroy(); app.account?.sync.stop(); await vault.close(); store.clear(); }
  /** Neu laden leert den Arbeitsspeicher: danach gibt es hier keinen Schlüssel und keinen Klartext mehr */
  async function lock(): Promise<void> { host.classList.add('zu'); const c = o.client; await shutDown(); if (c?.token) await Promise.race([c.logout().catch(() => {}), new Promise((r) => setTimeout(r, 1200))]); location.reload(); }
  leaveTab = async () => { const c = o.client; await shutDown(); if (c?.token) await Promise.race([c.logout().catch(() => {}), new Promise((r) => setTimeout(r, 800))]); };
  async function leave(): Promise<void> {
    if (app.account) { const n = app.account.sync.pending; if (!(await confirmBox({ title: 'Abmelden?', text: n ? `${n} ${n === 1 ? 'Änderung ist' : 'Änderungen sind'} noch nicht beim Konto angekommen und ${n === 1 ? 'geht' : 'gehen'} dabei verloren.` : 'Deine Daten bleiben im Konto. Auf diesem Gerät werden sie entfernt.', yes: 'Abmelden' }))) return; app.account.sync.stop(); await app.account.client.logout().catch(() => {}); }
    else if (!(await wipeQuestion())) return;
    call.destroy(); await vault.destroy(); try { localStorage.clear(); } catch { /* egal */ } location.reload();
  }

  /** Sitzung abgelaufen oder Passwort anderswo geändert */
  let asking = false;
  async function again(): Promise<void> {
    const a = app.account; if (asking || !a) return; asking = true; a.client.token = null; password = '';
    const pw = passwordField('Passwort deines Kontos', 'current-password'), old = passwordField('Bisheriges Passwort auf diesem Gerät', 'off'), err = h('p', { class: 'fehler', role: 'alert' }), go = h('button', { class: 'btn stark' }, 'Anmelden'); old.el.hidden = true; let ok = false;
    const form = h('form', { novalidate: true, onsubmit: async (e: Event) => { e.preventDefault(); go.disabled = true; err.textContent = ''; try { if (!ok) { await a.client.login(a.email, pw.input.value); ok = true; } if (!(await vault.checkPassword(pw.input.value))) { if (old.el.hidden) { old.el.hidden = false; err.textContent = 'Das Passwort wurde geändert. Mit dem bisherigen wird auch dieses Gerät umgestellt.'; go.disabled = false; old.input.focus(); return; } await vault.changePassword(old.input.value, pw.input.value); } d.close(); } catch (x) { err.textContent = passwordWords(x); go.disabled = false; } } }, h('h2', {}, 'Bitte neu anmelden'), h('p', {}, 'Bis dahin bleibt alles auf diesem Gerät und wird danach abgeglichen.'), pw.el, old.el, err, h('div', { class: 'knoepfe' }, h('button', { type: 'button', class: 'btn leise', onclick: () => d.close() }, 'Später'), go));
    const d = dialog('frage', 'Neu anmelden', [form], () => { asking = false; if (ok) a.sync.resume(); }); pw.input.focus();
  }
}
void boot();
