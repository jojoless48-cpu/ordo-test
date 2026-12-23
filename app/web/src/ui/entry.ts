/* Eintritt: nur dieses Gerät oder mit Konto. Danach sofort die Fläche. */
import { OrdoClient } from '../../../client/src/client.js';
import { Vault, type Db, type Rec, type VaultMeta } from '../core/vault.js';
import type { Id } from '../core/model.js';
import { freieTische } from '../core/ort.js';
import { calm, confirmBox, h, s } from './dom.js';
import { passwordField, passwordWords } from './password.js';
import { wipeQuestion } from './settings.js';

export interface Account { email: string; name: string; spaceId: string }
export interface Opened { vault: Vault; recs: Map<Id, Rec>; hidden: Map<string, unknown>; broken: number; name: string; account: Account | null; client: OrdoClient | null; password: string }
export interface EntryOptions { db: Db; meta: VaultMeta | null; server: boolean; client: () => OrdoClient }

export function entry(host: HTMLElement, o: EntryOptions): Promise<Opened> {
  return new Promise((done) => {
    const sheet = h('main', { class: 'eintritt' }), thread = s('svg', { class: 'eintritt-faden', viewBox: '0 0 1000 200', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { d: 'M0 40C180 190 330 178 480 96S760 20 1000 70', 'vector-effect': 'non-scaling-stroke' }));
    const wrap = h('div', { class: 'tuer' }, thread, h('div', { class: 'marke' }, 'Unyo'), sheet); host.append(wrap);
    const finish = (r: Opened) => { if (calm()) wrap.remove(); else { wrap.classList.add('auf'); setTimeout(() => wrap.remove(), 420); } done(r); };
    const page = (...kids: (Node | string | null)[]) => { sheet.replaceChildren(...kids.filter((k): k is Node | string => k !== null)); const t = sheet.querySelector('input') ?? sheet.querySelector('h1'); if (t) { if (t.matches('h1')) t.tabIndex = -1; t.focus(); } if (!calm()) sheet.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }); };
    const link = (t: string, f: () => void) => h('button', { type: 'button', class: 'btn leise', onclick: f }, t);
    const input = (label: string, type: string, auto: string, value = '') => { const i = h('input', { type, autocomplete: auto, value, required: true, maxlength: 254, autocapitalize: type === 'email' ? 'off' : 'words' }); return { el: h('div', { class: 'eingabe' }, h('label', {}, label, i)), input: i }; };
    /** Formular mit einem Knopf; Fehler stehen darunter, die Eingaben bleiben */
    const form = (title: string, intro: string | null, fields: HTMLElement[], button: string, act: () => Promise<void>, ...after: (Node | null)[]) => {
      const err = h('p', { class: 'fehler', role: 'alert' }), go = h('button', { class: 'btn stark' }, button);
      page(h('h1', {}, title), intro ? h('p', {}, intro) : null, h('form', { novalidate: true, onsubmit: async (e: Event) => { e.preventDefault(); if (go.disabled) return; const fehlt = [...sheet.querySelectorAll<HTMLInputElement>('input[type=password]')].find((x) => !x.value); if (fehlt) { err.textContent = 'Gib dein Passwort ein.'; fehlt.focus(); return; } go.disabled = true; go.textContent = 'Einen Moment …'; err.textContent = ''; await new Promise((r) => setTimeout(r, 30)); try { await act(); } catch (x) { err.textContent = passwordWords(x); sheet.querySelector<HTMLInputElement>('input[type=password]')?.select(); } go.disabled = false; go.textContent = button; } }, ...fields, err, go), ...after);
    };

    const choice = () => page(h('h1', {}, 'Unyo einrichten'), h('div', { class: 'zwei' },
      h('button', { onclick: vaultNew }, h('b', {}, 'Nur dieses Gerät'), h('span', {}, freieTische ? 'Ohne Konto. Alles liegt verschlüsselt hier. Anrufe gehen per Link.' : 'Ohne Konto. Alles liegt verschlüsselt hier. Anrufe gehen so nicht.')),
      h('button', { onclick: login }, h('b', {}, 'Mit Konto'), h('span', {}, 'Auf allen deinen Geräten, Ende-zu-Ende verschlüsselt. Mit Anrufen.'))));
    const back = () => (o.server ? link('Zurück', choice) : null);

    function vaultNew(): void {
      const a = passwordField('Passwort', 'new-password'), b = passwordField('Noch einmal', 'new-password');
      form('Dein Tresor', 'Mit diesem Passwort wird alles auf diesem Gerät verschlüsselt. Vergisst du es, kann dir niemand helfen.', [a.el, b.el], 'Anlegen', async () => {
        if (a.input.value !== b.input.value) { throw new Error('ungleich'); }
        const vault = await Vault.create(o.db, a.input.value, 'geraet'); void navigator.storage?.persist?.(); finish({ vault, recs: new Map(), hidden: new Map(), broken: 0, name: '', account: null, client: null, password: '' });
      }, back());
    }

    const enter = async (c: OrdoClient, password: string) => {
      const sp = await c.personalSpace(), account: Account = { email: c.email, name: c.name, spaceId: sp.id }, vault = await Vault.create(o.db, password, 'konto');
      await vault.write([['~konto', account], ['~vertrauen', c.exportTrust()]]); void navigator.storage?.persist?.();
      return () => finish({ vault, recs: new Map(), hidden: new Map(), broken: 0, name: c.name, account, client: c, password: '' });
    };
    function login(mail = ''): void {
      const e = input('E-Mail', 'email', 'username', typeof mail === 'string' ? mail : ''), p = passwordField('Passwort', 'current-password');
      form('Anmelden', null, [e.el, p.el], 'Anmelden', async () => { const c = o.client(); await c.login(e.input.value, p.input.value); if (!(await replace())) return; (await enter(c, p.input.value))(); }, h('div', { class: 'weitere' }, link('Konto erstellen', () => register(e.input.value)), link('Passwort vergessen', () => recover(e.input.value))), o.meta ? link('Zurück', locked) : back());
    }
    /** Liegt hier noch ein alter Stand, vorher fragen */
    const replace = async () => !o.meta || confirmBox({ title: 'Stand auf diesem Gerät ersetzen?', text: 'Was hier noch nicht mit dem Konto abgeglichen wurde, geht dabei verloren.', yes: 'Ersetzen' });
    function register(mail = ''): void {
      const n = input('Name', 'text', 'name'), e = input('E-Mail', 'email', 'username', mail), p = passwordField('Passwort', 'new-password');
      form('Konto erstellen', null, [n.el, e.el, p.el], 'Erstellen', async () => { if (!n.input.value.trim()) { n.input.focus(); throw new Error('name'); } const c = o.client(), { recoveryKey } = await c.register(e.input.value, p.input.value, n.input.value.trim()); if (!(await replace())) return; showKey(recoveryKey, await enter(c, p.input.value)); }, link('Ich habe schon ein Konto', () => login(e.input.value)), o.meta ? null : back());
    }
    function showKey(key: string, go: () => void): void {
      const next = h('button', { class: 'btn stark', disabled: true, onclick: go }, 'Weiter'), copy = h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(key); copy.textContent = 'Kopiert'; } catch { getSelection()?.selectAllChildren(code); } } }, 'Kopieren'), code = h('div', { class: 'schluessel', 'aria-label': 'Wiederherstellungsschlüssel' }, ...key.split('-').flatMap((g, i) => [i ? h('i', {}, '-') : null, h('span', {}, g)]));
      page(h('h1', {}, 'Dein Ersatzschlüssel'), h('p', {}, 'Vergisst du dein Passwort, kommst du nur damit wieder an deine Daten. Schreib ihn auf und leg ihn an einen sicheren Ort. Er wird nur jetzt gezeigt.'), code, h('div', { class: 'reihe' }, copy), h('label', { class: 'haken-zeile' }, h('input', { type: 'checkbox', onchange: (e: Event) => { next.disabled = !(e.target as HTMLInputElement).checked; } }), 'Ich habe ihn aufgeschrieben'), next);
    }
    function recover(mail = ''): void {
      const e = input('E-Mail', 'email', 'username', mail), k = input('Ersatzschlüssel', 'text', 'off'), p = passwordField('Neues Passwort', 'new-password'); k.input.autocapitalize = 'characters';
      form('Passwort vergessen', 'Mit deinem Ersatzschlüssel setzt du ein neues Passwort.', [e.el, k.el, p.el], 'Neues Passwort setzen', async () => { const c = o.client(); await c.recover(e.input.value, k.input.value, p.input.value); if (!(await replace())) return; (await enter(c, p.input.value))(); }, link('Zurück', () => login(e.input.value)));
    }
    function locked(): void {
      const p = passwordField('Passwort', 'current-password'), konto = o.meta!.mode === 'konto';
      form('Gesperrt', null, [p.el], 'Öffnen', async () => {
        const r = await Vault.unlock(o.db, p.input.value), account = (r.hidden.get('~konto') as Account | undefined) ?? null, client = account ? o.client() : null;
        const t = r.hidden.get('~vertrauen'); if (client && t) client.importTrust(t as never);
        finish({ ...r, name: account?.name ?? '', account, client, password: p.input.value });
      }, konto && o.server ? link('Anders anmelden', () => login()) : link('Passwort vergessen', forgot));
    }
    const forgot = () => page(h('h1', {}, 'Passwort vergessen'), h('p', {}, 'Ohne Passwort lässt sich dieser Tresor nicht öffnen, auch nicht von uns. Hast du eine Sicherung, kannst du neu anfangen und sie danach in den Einstellungen einspielen. Dafür brauchst du das Passwort von damals.'), h('div', { class: 'reihe' }, h('button', { class: 'btn', onclick: async () => { if (await wipeQuestion()) { await o.db.wipe(); location.reload(); } } }, 'Tresor löschen und neu anfangen'), link('Zurück', locked)));
    if (o.meta) locked(); else if (o.server) choice(); else vaultNew();
  });
}
/** Anderer Tab hat den Tresor offen */
export function busyTab(host: HTMLElement, take: () => void): () => void {
  const el = h('div', { class: 'tuer' }, h('div', { class: 'marke' }, 'Unyo'), h('main', { class: 'eintritt' }, h('h1', {}, 'Unyo ist schon offen'), h('p', {}, 'Damit nichts durcheinander kommt, schreibt immer nur ein Tab. Der andere speichert und sperrt sich, wenn du hier weitermachst.'), h('button', { class: 'btn stark', onclick: take }, 'Hier weitermachen'))); host.append(el); el.querySelector('button')!.focus(); return () => el.remove();
}
