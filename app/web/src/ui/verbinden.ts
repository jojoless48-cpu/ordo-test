/* Konten verbinden: Mail mit Kalender und Kontakten, oder ein Kalender-Link. Dieselben Teile in Einrichtung und Einstellungen. */
import { POST_DA, PostFehler, type Fund } from '../core/post.js';
import type { Konto, Server } from '../core/model.js';
import type { App } from './app.js';
import { confirmBox, dialog, h } from './dom.js';
import { passwordField } from './password.js';

type Neu = Omit<Konto, 'id' | 'k' | 'created'>;
const wort = (e: unknown) => (e instanceof PostFehler ? e.message : 'Das hat nicht geklappt. Versuch es noch einmal.');
const feld = (label: string, p: Record<string, unknown>) => { const i = h('input', { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 2000, ...p }); return { el: h('div', { class: 'eingabe' }, h('label', {}, label, i)), i }; };

/** Erst die Adresse, dann nur das, was bei diesem Anbieter wirklich nötig ist */
export function mailForm(app: App, fertig: (briefe: number, mail: string) => void): HTMLElement {
  const box = h('div', { class: 'verbinden' });
  const anfang = (wert = '', hinweis = '') => {
    const mail = feld('Deine Mailadresse', { type: 'email', value: wert, autocomplete: 'email' }), err = h('p', { class: 'fehler', role: 'alert' }, hinweis), go = h('button', { class: 'btn stark' }, 'Konto verbinden');
    box.replaceChildren(h('form', { novalidate: true, onsubmit: async (e: Event) => { e.preventDefault(); const m = mail.i.value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { err.textContent = 'Diese Mailadresse ist nicht vollständig.'; mail.i.focus(); return; } go.disabled = true; err.textContent = ''; try { zugang(m, await app.post.erkenne(m)); } catch (x) { err.textContent = wort(x); go.disabled = false; } } }, mail.el, err, go));
  };
  const zugang = (mail: string, f: Fund) => {
    if (f.art === 'microsoft') { box.replaceChildren(h('p', {}, `${mail} liegt bei Microsoft. Microsoft lässt nur Programme hinein, die dort angemeldet sind. Unyo ist es noch nicht, deshalb geht dieses Konto im Moment nicht.`), h('button', { class: 'btn', onclick: () => anfang() }, 'Andere Adresse')); return; }
    const v = f.vorlage, sicher = f.art === 'bekannt', pw = passwordField(v?.hilfe ? 'Passwort für Programme' : 'Passwort deiner Mail', 'off'), nutzer = feld('Benutzername', { type: 'text', value: mail });
    const server = (l: string, s: Server | undefined, d: string, p: number) => { const a = feld(l, { type: 'text', value: s?.host ?? d }), n = feld('Anschluss', { type: 'number', min: 1, max: 65535, value: String(s?.port ?? p) }); return { el: h('div', { class: 'server' }, a.el, n.el), wert: (): Server => ({ host: a.i.value.trim(), port: +n.i.value, tls: ![143, 587, 25].includes(+n.i.value) }) }; };
    const dom = mail.split('@')[1]!, ein = server('Server für Eingang', v?.imap, 'imap.' + dom, 993), aus = server('Server für Ausgang', v?.smtp, 'smtp.' + dom, 465);
    const mit = (l: string) => h('label', { class: 'haken-zeile' }, h('input', { type: 'checkbox', checked: true }), l), kal = v?.dav?.kalender ? mit('Kalender dazu') : null, kon = v?.dav?.kontakte ? mit('Kontakte dazu') : null, an = (x: HTMLElement | null) => !!x?.querySelector('input')!.checked;
    const err = h('p', { class: 'fehler', role: 'alert' }), go = h('button', { class: 'btn stark' }, 'Verbinden');
    box.replaceChildren(h('form', { novalidate: true, onsubmit: async (e: Event) => {
      e.preventDefault(); if (!pw.input.value) { pw.input.focus(); return; } const imap = ein.wert(), smtp = aus.wert(), dav = { ...(an(kal) ? { kalender: v!.dav!.kalender! } : {}), ...(an(kon) ? { kontakte: v!.dav!.kontakte! } : {}) };
      const k: Neu = { mail, name: app.settings().name, benutzer: nutzer.i.value.trim() || mail, passwort: v?.hilfe && /^[a-z\s-]+$/i.test(pw.input.value) ? pw.input.value.replace(/\s/g, '') : pw.input.value, imap, smtp, ...(Object.keys(dav).length ? { dav } : {}) };
      if (!(await app.gate({ title: 'Mail verbinden', what: `Adresse und Passwort von ${mail}`, notIncluded: 'Alles, was in Unyo liegt. Das Passwort wird nur hier verschlüsselt aufbewahrt und geht direkt zu deinem Anbieter.', to: [...new Set([imap.host, smtp.host, ...Object.values(dav).map((x) => new URL(x).hostname)])].join(', ') }))) return;
      go.disabled = true; go.textContent = 'Wird geprüft …'; err.textContent = ''; try { const n = await app.post.verbinde(k); fertig(n, mail); } catch (x) { err.textContent = wort(x); go.disabled = false; go.textContent = 'Verbinden'; if (x instanceof PostFehler && x.code === 'adresse') mehr.open = true; pw.input.select(); }
    } }, h('p', { class: 'wer' }, h('b', {}, mail), h('button', { type: 'button', class: 'btn leise', onclick: () => anfang(mail) }, 'Ändern')),
      v?.hilfe ? h('div', { class: 'hilfe' }, h('p', {}, v.hilfe.text), h('a', { class: 'btn', href: v.hilfe.link, target: '_blank', rel: 'noreferrer' }, `${new URL(v.hilfe.link).hostname.replace(/^www\./, '')} öffnen`)) : null, pw.el, kal, kon, err, go));
    const mehr = h('details', { open: !sicher }, h('summary', {}, 'Servereinstellungen'), nutzer.el, ein.el, aus.el); box.querySelector('.fehler')!.before(mehr); pw.input.focus();
  };
  anfang(); return box;
}
/** Kalender über einen Link (iCal), zum Beispiel von Google, Outlook, Schule oder Verein. Nur lesen. */
export function kalenderForm(app: App, fertig: (termine: number) => void): HTMLElement {
  const link = feld('Kalender-Link', { type: 'url', placeholder: 'https://… .ics' }), err = h('p', { class: 'fehler', role: 'alert' }), go = h('button', { class: 'btn stark' }, 'Verbinden');
  return h('form', { class: 'verbinden', novalidate: true, onsubmit: async (e: Event) => {
    e.preventDefault(); let u: URL; try { u = new URL(link.i.value.trim().replace(/^webcals?:/i, 'https:')); if (u.protocol !== 'https:') throw 0; } catch { err.textContent = 'Das ist kein Kalender-Link. Er beginnt mit https oder webcal.'; return; }
    if (!(await app.gate({ title: 'Kalender verbinden', what: 'Die Bitte um diesen Kalender, danach alle paar Minuten wieder', notIncluded: 'Deine eigenen Termine. Unyo liest nur und ändert dort nichts.', to: u.hostname }))) return;
    go.disabled = true; err.textContent = ''; try { fertig(await app.post.verbinde({ mail: u.hostname, name: '', benutzer: '', passwort: '', ics: u.href })); link.i.value = ''; } catch (x) { err.textContent = wort(x); } go.disabled = false;
  } }, link.el, h('details', {}, h('summary', {}, 'Wo finde ich den Link?'), h('p', { class: 'klein' }, 'Google Kalender: Einstellungen des Kalenders, „Privatadresse im iCal-Format“. Outlook im Browser: Einstellungen, Kalender, Freigegebene Kalender, Kalender veröffentlichen, ICS. Wer den Link hat, kann den Kalender lesen, also gib ihn nicht weiter.')), err, go);
}
const zeigDialog = (titel: string, bau: (zu: () => void) => HTMLElement) => { const d = dialog('frage', titel, [h('h2', {}, titel), bau(() => d.close()), h('div', { class: 'knoepfe' }, h('button', { class: 'btn leise', onclick: () => d.close() }, 'Abbrechen'))]); d.el.querySelector('input')?.focus(); };
export const mailDialog = (app: App) => zeigDialog('Mail verbinden', (zu) => mailForm(app, (_n, m) => { zu(); app.ui.toast(`${m} ist verbunden. Deine Briefe kommen gerade an.`); }));
export const kalenderDialog = (app: App) => zeigDialog('Kalender verbinden', (zu) => kalenderForm(app, (n) => { zu(); app.ui.toast(`Verbunden, ${n} Termine.`); }));

/** Liste der Verbindungen mit Zustand */
export function verbindungen(app: App): HTMLElement {
  const box = h('div', { class: 'verbindungen' }); if (!POST_DA()) { box.append(h('p', { class: 'klein' }, 'Mail und Kalender verbinden geht im Programm für Windows, Mac und Linux.')); return box; }
  const male = () => { box.replaceChildren(...app.post.konten().map((k) => h('div', { class: 'konto' + (k.fehler ? ' stockt' : '') }, h('i', { 'aria-hidden': 'true' }), h('div', {}, h('b', {}, k.mail), h('span', {}, k.fehler ? new PostFehler(k.fehler).message : [k.imap && 'Mail', (k.ics || k.dav?.kalender) && 'Kalender', k.dav?.kontakte && 'Kontakte'].filter(Boolean).join(', '))), h('button', { class: 'btn leise', onclick: async () => { if (await confirmBox({ title: `${k.mail} trennen?`, text: 'Briefe und Termine aus dieser Verbindung verschwinden hier. Beim Anbieter bleibt alles, wie es ist.', yes: 'Trennen' })) { app.post.trenne(k.id); male(); } } }, 'Trennen'))), h('div', { class: 'reihe' }, h('button', { class: 'btn', onclick: () => mailDialog(app) }, 'Mail verbinden'), h('button', { class: 'btn', onclick: () => kalenderDialog(app) }, 'Kalender verbinden'))); };
  male(); app.store.onChange((cs) => { if (box.isConnected && cs.some((c) => (c.after ?? c.before)?.k === 'konto')) male(); }); return box;
}
