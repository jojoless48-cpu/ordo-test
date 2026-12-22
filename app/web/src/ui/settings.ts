/* Einstellungen: Name, Dunkel, KI, Sicherheit, Protokoll, Abmelden. Mehr nicht. */
import type { Backup } from '../core/vault.js';
import { Vault, WrongPassword } from '../core/vault.js';
import { newId, type Entity } from '../core/model.js';
import type { Assistant } from '../core/ports.js';
import { pruefeAdresse, STANDARD_ADRESSE } from '../../../ai/index.js';
import type { App } from './app.js';
import { confirmBox, dialog, h } from './dom.js';
import { passwordField, passwordWords } from './password.js';

export class SettingsView {
  el: HTMLElement; constructor(private app: App, private ai: Assistant, private leave: () => Promise<void>) { this.el = h('div', { class: 'einstellungen' }); }
  render(): void {
    const { app } = this, st = app.settings(), name = h('input', { type: 'text', value: st.name, maxlength: 80, autocomplete: 'off', onchange: () => app.set({ name: name.value.trim() }) });
    const dark = h('div', { class: 'umschalten', role: 'group', 'aria-label': 'Dunkel' }, ...([['auto', 'Automatisch'], ['aus', 'Hell'], ['an', 'Dunkel']] as const).map(([v, l]) => h('button', { 'aria-pressed': String(st.dark === v), onclick: () => { app.set({ dark: v }); dark.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === l))); } }, l)));
    const log = app.store.all('log').sort((a, b) => b.created - a.created).slice(0, 100), fmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { const f = file.files?.[0]; file.value = ''; if (f) await this.restore(f); } }), mode = app.account ? `Mit Konto: ${app.account.email}` : 'Nur dieses Gerät';
    this.el.replaceChildren(h('h2', {}, 'Einstellungen'), h('p', { class: 'modus' }, mode),
      h('section', {}, h('label', { class: 'feld' }, h('span', {}, 'Name'), name), h('div', { class: 'feld' }, h('span', {}, 'Aussehen'), dark)),
      this.aiPart(),
      h('section', {}, h('h3', {}, 'Sicherheit'), h('div', { class: 'reihe' }, h('button', { class: 'btn', onclick: () => void app.lock() }, 'Jetzt sperren'), h('button', { class: 'btn', onclick: () => this.password() }, 'Passwort ändern'), h('button', { class: 'btn', onclick: () => void this.backup() }, 'Sicherung speichern'), h('button', { class: 'btn', onclick: () => file.click() }, 'Sicherung einspielen')), file, h('p', { class: 'klein' }, 'Nach 15 Minuten ohne Eingabe sperrt sich ORDO von selbst.')),
      h('details', { class: 'protokoll' }, h('summary', {}, 'Was nach außen ging'), log.length ? h('ul', {}, ...log.map((l) => h('li', {}, h('span', {}, fmt.format(l.created)), h('b', {}, l.what), h('span', {}, `${l.ok ? 'Freigegeben' : 'Nicht freigegeben'}, ${l.to}`)))) : h('p', { class: 'klein' }, 'Bisher nichts.')),
      h('section', {}, h('button', { class: 'btn leise', onclick: () => void this.leave() }, app.account ? 'Abmelden' : 'Tresor löschen')));
  }
  private aiPart(): HTMLElement {
    const { app } = this, a = () => app.settings().ai, put = (p: Partial<{ on: boolean; url: string; model: string }>) => app.set({ ai: { ...a(), ...p } });
    const state = h('p', { class: 'klein', role: 'status' }), pick = h('select', { 'aria-label': 'Modell', onchange: () => { put({ model: pick.value }); void check(); } }), url = h('input', { type: 'url', value: a().url || STANDARD_ADRESSE, spellcheck: 'false', onchange: () => { if (!pruefeAdresse(url.value)) { state.textContent = 'Nur eine Adresse auf diesem Rechner geht, zum Beispiel ' + STANDARD_ADRESSE; url.setAttribute('aria-invalid', 'true'); return; } url.removeAttribute('aria-invalid'); put({ url: url.value.trim() }); void check(); } });
    const fill = (names: string[]) => { const m = a().model; pick.replaceChildren(...(names.length ? [] : [h('option', { value: '' }, 'Keines gefunden')]), ...[...new Set([...(m ? [m] : []), ...names])].map((n) => h('option', { value: n }, n))); pick.value = m || names[0] || ''; };
    const check = async () => { state.textContent = 'Prüfe …'; const names = await this.ai.models().catch(() => []); if (!a().model && names[0]) put({ model: names[0] }); fill(names); state.textContent = names.length ? (await this.ai.status()).text : 'Auf diesem Rechner antwortet kein Modell. Unten steht, wie du eines einrichtest.'; };
    const more = h('div', { class: 'felder', hidden: !a().on }, h('label', { class: 'feld' }, h('span', {}, 'Adresse'), url), h('label', { class: 'feld' }, h('span', {}, 'Modell'), pick), h('div', { class: 'reihe' }, h('button', { class: 'btn', onclick: () => void check() }, 'Prüfen')), state,
      h('details', {}, h('summary', {}, 'Modell einrichten'), h('ol', {}, h('li', {}, 'Lade Ollama von ollama.com und installiere es.'), h('li', {}, 'Öffne das Terminal und gib ein: ', h('code', {}, 'ollama pull qwen3:4b')), h('li', {}, 'Komm zurück und drücke „Prüfen“.')), h('p', { class: 'klein' }, `Das Modell ist etwa 2,5 GB groß und braucht rund 8 GB Arbeitsspeicher; auf älteren Rechnern antwortet es langsam. Es irrt sich manchmal, deshalb fragt ORDO vor größeren Änderungen nach. Läuft ORDO nicht unter 127.0.0.1, muss Ollama diese Adresse erst erlauben: `, h('code', {}, `OLLAMA_ORIGINS=${location.origin}`), '. Am Handy geht das nicht.')));
    fill([]); if (a().on) void check();
    return h('section', {}, h('h3', {}, 'KI auf diesem Rechner'), h('label', { class: 'schalter' }, h('input', { type: 'checkbox', role: 'switch', checked: a().on, onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; put({ on, url: a().url || STANDARD_ADRESSE }); more.hidden = !on; if (on) void check(); } }), h('i', {}), 'Sprachmodell benutzen'), h('p', { class: 'klein' }, 'Ohne Modell versteht ORDO klare Sätze. Mit Modell auch freie. Nichts davon verlässt diesen Rechner.'), more);
  }
  private password(): void {
    const { app } = this, old = passwordField('Bisheriges Passwort', 'current-password'), fresh = passwordField('Neues Passwort', 'new-password'), again = passwordField('Neues Passwort wiederholen', 'new-password'), err = h('p', { class: 'fehler', role: 'alert' }), go = h('button', { class: 'btn stark' }, 'Ändern');
    const form = h('form', { onsubmit: async (e: Event) => {
      e.preventDefault(); if (fresh.input.value !== again.input.value) { err.textContent = 'Die beiden neuen Passwörter sind nicht gleich.'; return; } go.disabled = true; err.textContent = '';
      try {
        if (!(await app.vault.checkPassword(old.input.value))) throw new WrongPassword();
        if (app.account) { await app.account.client.changePassword(old.input.value, fresh.input.value); app.account.sync.resume(); }
        await app.vault.changePassword(old.input.value, fresh.input.value); d.close(); app.ui.toast(app.account ? 'Passwort geändert. Deine anderen Geräte müssen sich neu anmelden.' : 'Passwort geändert. Alte Sicherungen öffnen sich weiter mit dem alten.');
      } catch (x) { err.textContent = passwordWords(x); go.disabled = false; }
    } }, h('h2', {}, 'Passwort ändern'), old.el, fresh.el, again.el, err, h('div', { class: 'knoepfe' }, h('button', { type: 'button', class: 'btn leise', onclick: () => d.close() }, 'Abbrechen'), go));
    const d = dialog('frage', 'Passwort ändern', [form]); old.input.focus();
  }
  private async backup(): Promise<void> {
    const n = this.app.store.entities().filter((e) => e.k !== 'log' && e.k !== 'settings').length;
    if (!(await this.app.gate({ title: 'Sicherung speichern', what: `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}, mit deinem Passwort verschlüsselt`, notIncluded: 'Dein Passwort. Ohne das Passwort ist die Datei wertlos, auch für dich.', to: 'Datei in deinen Downloads' }))) return;
    const b = await this.app.vault.backup(), u = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' })), a = h('a', { href: u, download: `ordo-sicherung-${this.app.today()}.json` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10_000);
  }
  private async restore(f: File): Promise<void> {
    let b: Backup; try { b = JSON.parse(await f.text()) as Backup; if (b.ordo !== 'sicherung') throw 0; } catch { this.app.ui.toast('Das ist keine Sicherung von ORDO.'); return; }
    const pw = passwordField('Passwort der Sicherung', 'off'), err = h('p', { class: 'fehler', role: 'alert' }), go = h('button', { class: 'btn stark' }, 'Einspielen');
    const form = h('form', { onsubmit: async (e: Event) => { e.preventDefault(); go.disabled = true; try { const all = await Vault.openBackup(b, pw.input.value); d.close(); this.takeIn(all); } catch (x) { err.textContent = x instanceof WrongPassword ? 'Damit lässt sich die Sicherung nicht öffnen.' : 'Die Datei ist beschädigt.'; go.disabled = false; } } }, h('h2', {}, 'Sicherung einspielen'), h('p', {}, 'Fehlendes kommt dazu. Was hier schon anders ist, bleibt, und die Fassung aus der Sicherung wird daneben gelegt.'), pw.el, err, h('div', { class: 'knoepfe' }, h('button', { type: 'button', class: 'btn leise', onclick: () => d.close() }, 'Abbrechen'), go));
    const d = dialog('frage', 'Sicherung einspielen', [form]); pw.input.focus();
  }
  private takeIn(all: Entity[]): void {
    const s = this.app.store, here = new Map(s.entities().map((e) => [e.id, e])), str = (e: Entity) => JSON.stringify(Object.entries(e).sort(([a], [b]) => a.localeCompare(b))); let add = 0, both = 0;
    s.change('Sicherung eingespielt', (t) => { for (const e of all) { if (e.k === 'settings') continue; const cur = here.get(e.id); if (!cur) { t.put(e); if (e.k !== 'log') add++; } else if (str(cur) !== str(e) && e.k !== 'log') { both++; const c = { ...e, id: newId() } as Entity; if (c.k === 'note') { c.text += '\n(Sicherung)'; c.x += c.w + 24; } else if (c.k === 'list') { c.title += ' (Sicherung)'; c.x += c.w + 24; for (const x of all) if (x.k === 'task' && x.list === e.id) t.put({ ...x, id: newId(), list: c.id }); } else if (c.k === 'event') c.title += ' (Sicherung)'; else if (c.k === 'contact') c.name += ' (Sicherung)'; else if (c.k === 'task') { if (cur.k === 'task' && cur.text === c.text) { both--; continue; } c.text += ' (Sicherung)'; } t.put(c); } } });
    this.app.ui.toast(add || both ? `${add} dazugekommen${both ? `, ${both} liegen als zweite Fassung daneben` : ''}` : 'Alles aus der Sicherung ist schon da.', add || both ? { label: 'Rückgängig', run: () => this.app.undo() } : undefined);
  }
}
export const wipeQuestion = () => confirmBox({ title: 'Tresor löschen?', text: 'Alle Notizen, Listen, Termine und Kontakte auf diesem Gerät sind danach weg. Das lässt sich nicht rückgängig machen.', yes: 'Endgültig löschen', tick: 'Ich habe eine Sicherung oder brauche nichts davon' });
