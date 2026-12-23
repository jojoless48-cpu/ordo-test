/* Einstellungen: Name, Dunkel, KI, Sicherheit, Protokoll, Abmelden. Mehr nicht. */
import type { Backup } from '../core/vault.js';
import { Vault, WrongPassword } from '../core/vault.js';
import { newId, type Entity } from '../core/model.js';
import type { Assistant } from '../core/ports.js';
import { BROWSER_MODELLE, browserAbbrechen, browserEntfernen, browserLaden, browserStand, imBrowserDabei, IM_BROWSER, pruefeAdresse, STANDARD_ADRESSE } from '../../../ai/index.js';
import type { App } from './app.js';
import { ELEMENTE, wert, type Element, type Was } from '../core/aussehen.js';
import { confirmBox, dialog, h } from './dom.js';
import { passwordField, passwordWords } from './password.js';
import { verbindungen } from './verbinden.js';

export class SettingsView {
  /** gesetzt in main.ts */ einrichten: () => void = () => {};
  el: HTMLElement; constructor(private app: App, private ai: Assistant, private leave: () => Promise<void>) { this.el = h('div', { class: 'einstellungen' }); }
  render(): void {
    const { app } = this, st = app.settings(), name = h('input', { type: 'text', value: st.name, maxlength: 80, autocomplete: 'off', onchange: () => app.set({ name: name.value.trim() }) });
    const log = app.store.all('log').sort((a, b) => b.created - a.created).slice(0, 100), fmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { const f = file.files?.[0]; file.value = ''; if (f) await this.restore(f); } }), mode = app.account ? `Mit Konto: ${app.account.email}` : 'Nur dieses Gerät';
    this.el.replaceChildren(h('h2', {}, 'Einstellungen'), h('p', { class: 'modus' }, mode),
      h('section', {}, h('label', { class: 'feld' }, h('span', {}, 'Name'), name), ),
      this.look(),
      h('section', {}, h('h3', {}, 'Verbindungen'), verbindungen(app)),
      this.aiPart(),
      h('section', {}, h('h3', {}, 'Sicherheit'), h('div', { class: 'reihe' }, h('button', { class: 'btn', onclick: () => void app.lock() }, 'Jetzt sperren'), h('button', { class: 'btn', onclick: () => this.password() }, 'Passwort ändern'), h('button', { class: 'btn', onclick: () => void this.backup() }, 'Sicherung speichern'), h('button', { class: 'btn', onclick: () => file.click() }, 'Sicherung einspielen'), h('button', { class: 'btn', onclick: () => this.einrichten() }, 'Einrichtung öffnen')), file, h('p', { class: 'klein' }, 'Nach 15 Minuten ohne Eingabe sperrt sich Unyo von selbst.')),
      h('details', { class: 'protokoll' }, h('summary', {}, 'Was nach außen ging'), log.length ? h('ul', {}, ...log.map((l) => h('li', {}, h('span', {}, fmt.format(l.created)), h('b', {}, l.what), h('span', {}, `${l.ok ? 'Freigegeben' : 'Nicht freigegeben'}, ${l.to}`)))) : h('p', { class: 'klein' }, 'Bisher nichts.')),
      this.fassung(),
      h('section', {}, h('button', { class: 'btn leise', onclick: () => void this.leave() }, app.account ? 'Abmelden' : 'Tresor löschen')));
  }
  private fassung(): HTMLElement | string { const p = window.ordoProgramm; if (!p?.fassung) return ''; const t = h('p', { class: 'klein' }), k = h('button', { class: 'btn', hidden: true, onclick: () => p.neustart?.() }); void p.fassung().then((f) => { if (!f) return; t.textContent = f.neu ? (f.fertig ? `Fassung ${f.neu} ist geladen und wird beim Schließen eingesetzt.` : `Fassung ${f.neu} ist da.`) : `Fassung ${f.version}. Unyo sieht beim Öffnen selbst bei GitHub nach neuen Fassungen. Von dir wird dabei nichts mitgeschickt.`; k.hidden = !f.neu; k.textContent = f.fertig ? 'Jetzt neu starten' : 'Herunterladen'; }); return h('section', {}, h('h3', {}, 'Programm'), t, k); }
  /** Aus der einen Liste gebaut: was die KI ändern kann, geht hier auch von Hand */
  look(nur?: Was[]): HTMLElement {
    const { app } = this, jetzt = () => app.settings().aussehen;
    const f = h('div', { class: 'felder' }, ...(Object.entries(ELEMENTE) as [Was, Element][]).filter(([w]) => (!nur || nur.includes(w)) && (w !== 'groesse' || 'ordoProgramm' in window)).map(([w, e]) => { if (nur) { const g = h('div', { class: 'pillen', role: 'group', 'aria-label': e.name }, ...Object.entries(e.werte).map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(wert(jetzt(), w) === v), onclick: (x: Event) => { app.set({ aussehen: { ...jetzt(), [w]: v } }); for (const b of g.children) b.setAttribute('aria-pressed', String(b === x.currentTarget)); } }, l))); return h('div', { class: 'pillenreihe' }, h('span', {}, e.name), g); } const s: HTMLSelectElement = h('select', { 'aria-label': e.name, onchange: () => app.set({ aussehen: { ...jetzt(), [w]: s.value } }) }, ...Object.entries(e.werte).map(([v, l]) => h('option', { value: v }, l))); s.value = wert(jetzt(), w); return h('label', { class: 'feld' }, h('span', {}, e.name), s); }), nur ? null : h('button', { class: 'btn', onclick: () => { app.set({ aussehen: {} }); this.render(); } }, 'Alles zurücksetzen')); return nur ? f : h('details', { class: 'aussehen' }, h('summary', {}, 'Aussehen'), f);
  }
  aiPart(gefuehrt = false): HTMLElement {
    const { app } = this, a = () => app.settings().ai; const put = (p: Partial<{ on: boolean; url: string; model: string }>) => app.set({ ai: { ...a(), ...p } });
    const dabei = imBrowserDabei(), state = h('p', { class: 'klein', role: 'status' });
    if (dabei && !a().on && !a().model) put({ url: IM_BROWSER });
    const inBrowser = () => dabei && a().url === IM_BROWSER;

    /* Weg 1: im Browser, ohne Installation */
    const karten = h('div', { class: 'modelle' }); let laedt = '';
    const male = async (frisch = false) => {
      const b = await browserStand(frisch); if (!inBrowser()) return;
      if (!b.geht) { karten.replaceChildren(h('p', { class: 'klein' }, 'ordoProgramm' in window ? 'Die Grafik dieses Rechners reicht für ein Sprachmodell nicht aus. Klare Sätze versteht Unyo auch ohne.' : 'Dieser Browser kann kein Modell ausführen. Es geht am Computer mit einem aktuellen Chrome, Edge oder Safari. Klare Sätze versteht Unyo auch ohne.')); return; }
      karten.replaceChildren(...BROWSER_MODELLE.map((m) => { const da = b.da.includes(m.id), an = da && a().model === m.id;
        const bar = h('progress', { max: 1, value: 0, hidden: laedt !== m.id, 'aria-label': 'Fortschritt' });
        return h('div', { class: 'modell' + (an ? ' an' : '') }, h('div', {}, h('b', {}, m.name), h('span', {}, da ? (an ? 'wird benutzt' : 'geladen') : m.gb)), h('p', { class: 'klein' }, m.wofuer), bar, h('div', { class: 'reihe' },
          laedt === m.id ? h('button', { class: 'btn', onclick: () => { laedt = ''; browserAbbrechen(); } }, 'Abbrechen') : da ? (an ? null : h('button', { class: 'btn', onclick: () => { put({ on: true, model: m.id }); void male(); } }, 'Benutzen')) : h('button', { class: 'btn', disabled: !!laedt, onclick: () => void lade(m.id, m.name, m.gb) }, 'Laden'),
          da && !laedt ? h('button', { class: 'btn leise', onclick: async () => { await browserEntfernen(m.id).catch(() => {}); if (a().model === m.id) put({ model: '' }); void male(true); } }, 'Entfernen') : null)); }));
    };
    const lade = async (id: string, name: string, gb: string) => {
      if (!(await app.gate({ title: 'KI-Modell laden', what: `Die Bitte um eine öffentliche Datei (Modell „${name}“, ${gb})`, notIncluded: 'Nichts von deinen Daten. Danach arbeitet das Modell nur auf diesem Gerät, auch ohne Internet.', to: 'huggingface.co' }))) return;
      laedt = id; void navigator.storage?.persist?.(); await male(); const bar = karten.querySelector<HTMLProgressElement>('progress:not([hidden])'); state.textContent = 'Wird geladen. Lass Unyo so lange offen.';
      try { await browserLaden(id, (p) => { const e = karten.querySelector<HTMLProgressElement>('progress:not([hidden])') ?? bar; if (e) e.value = p; state.textContent = p < 1 ? `Wird geladen, ${Math.round(p * 100)} %. Lass Unyo so lange offen.` : 'Gleich fertig …'; }); put({ on: true, model: id }); laedt = ''; state.textContent = 'Fertig. Frag oben einfach los.'; }
      catch (e) { laedt = ''; state.textContent = (e as Error).message; }
      void male(true);
    };

    /* Weg 2: ein Modellprogramm auf diesem Rechner (Ollama, LM Studio) */
    const pick: HTMLSelectElement = h('select', { 'aria-label': 'Modell', onchange: () => { put({ model: pick.value, ...(gefuehrt ? { on: true } : {}) }); void check(); } }), url = h('input', { type: 'url', value: a().url && a().url !== IM_BROWSER ? a().url : STANDARD_ADRESSE, spellcheck: 'false', onchange: () => { if (!pruefeAdresse(url.value)) { state.textContent = 'Nur eine Adresse auf diesem Rechner geht, zum Beispiel ' + STANDARD_ADRESSE; url.setAttribute('aria-invalid', 'true'); return; } url.removeAttribute('aria-invalid'); put({ url: url.value.trim() }); void check(); } });
    const fill = (names: string[]) => { const m = names.includes(a().model) || !names.length ? a().model : names[0]!; pick.replaceChildren(...(names.length ? [] : [h('option', { value: '' }, 'Keines gefunden')]), ...names.map((n) => h('option', { value: n }, n))); pick.value = names.length ? m : ''; };
    const check = async () => { state.textContent = 'Prüfe …'; const names = await this.ai.models().catch((): string[] => []); if (inBrowser()) return; const first = names[0]; if (first && (gefuehrt || !names.includes(a().model))) put({ model: names.includes(a().model) ? a().model : first, ...(gefuehrt ? { on: true } : {}) }); fill(names); state.textContent = names.length ? (await this.ai.status()).text : 'Auf diesem Rechner antwortet kein Modell. Unten steht, wie du eines einrichtest.'; };
    const lokal = h('div', { class: 'felder' }, h('label', { class: 'feld' }, h('span', {}, 'Adresse'), url), h('label', { class: 'feld' }, h('span', {}, 'Modell'), pick), h('div', { class: 'reihe' }, h('button', { class: 'btn', onclick: () => void check() }, 'Prüfen')),
      h('details', {}, h('summary', {}, 'Ollama einrichten'), h('ol', {}, h('li', {}, 'Lade Ollama von ollama.com und installiere es.'), h('li', {}, 'Öffne das Terminal und gib ein: ', h('code', {}, 'ollama pull qwen3.5:4b')), ...(location.hostname === '127.0.0.1' || location.hostname === 'localhost' ? [] : [h('li', {}, 'Erlaube Ollama diese Seite. Mac: ', h('code', {}, `launchctl setenv OLLAMA_ORIGINS "${location.origin}"`), ' und Ollama neu starten. Windows: Umgebungsvariable OLLAMA_ORIGINS mit diesem Wert anlegen.')]), h('li', {}, 'Komm zurück und drücke „Prüfen“.')), h('p', { class: 'klein' }, 'Der Download ist etwa 3,5 GB groß; der Rechner sollte 8 GB Arbeitsspeicher haben. In Safari geht dieser Weg nur, wenn Unyo selbst auf dem Rechner läuft.')));
    const wo = h('div', { class: 'umschalten', role: 'group', 'aria-label': 'Wo das Modell läuft' }, ...([[true, 'ordoProgramm' in window ? 'In Unyo' : 'Im Browser'], [false, 'Mit Ollama']] as const).map(([b, l]) => h('button', { 'aria-pressed': String(inBrowser() === b), onclick: () => { if (inBrowser() === b) return; put({ url: b ? IM_BROWSER : url.value.trim() || STANDARD_ADRESSE, model: '' }); zeige(); } }, l)));
    const zeige = () => { const b = inBrowser(); state.textContent = ''; karten.hidden = !b; lokal.hidden = b; wo.querySelectorAll('button').forEach((x, i) => x.setAttribute('aria-pressed', String((i === 0) === b))); if (b) void male(); else { fill([]); void check(); } };
    const more = h('div', { class: 'felder', hidden: !gefuehrt && !a().on }, dabei && !gefuehrt ? wo : null, karten, lokal, state, h('p', { class: 'klein' }, 'Ein Modell irrt sich manchmal. Vor größeren Änderungen fragt Unyo deshalb nach.'));
    if (a().on || gefuehrt) zeige();
    return h('section', {}, gefuehrt ? null : h('h3', {}, 'KI auf diesem Gerät'), gefuehrt ? null : h('label', { class: 'schalter' }, h('input', { type: 'checkbox', role: 'switch', checked: a().on, onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; put({ on }); more.hidden = !on; if (on) zeige(); } }), h('i', {}), 'Sprachmodell benutzen'), gefuehrt ? null : h('p', { class: 'klein' }, 'Kostenlos. Ohne Modell versteht Unyo klare Sätze, mit Modell auch freie. Deine Daten bleiben auf diesem Gerät.'), more);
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
    let b: Backup; try { b = JSON.parse(await f.text()) as Backup; if (b.ordo !== 'sicherung') throw 0; } catch { this.app.ui.toast('Das ist keine Sicherung von Unyo.'); return; }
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
