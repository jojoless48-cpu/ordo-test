/* Alles mit einem Menschen an einem Faden: Briefe, Termine, Notizen. Unten schreibt man einfach weiter; das Konto sucht Unyo aus. */
import { dayOf, dayWords } from '../core/calendar.js';
import type { Brief, Contact } from '../core/model.js';
import { POST_DA, PostFehler } from '../core/post.js';
import type { App } from './app.js';
import { firstLine, h, icon } from './dom.js';
import { mailDialog } from './verbinden.js';

const UHR = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }), SCHRITT = 30;
const kern = (b: string) => b.replace(/^(?:(?:re|aw|wg|fwd?|antw)\s*:\s*)+/i, '').trim();
/** Zitate alter Briefe abtrennen: sie hängen ja schon am Faden */
export function ohneZitat(t: string): [string, string] { const z = t.split('\n'), i = z.findIndex((l, n) => /^\s*>/.test(l) || (/^(?:Am|On)\s.{6,200}(?:schrieb|wrote).{0,120}:?\s*$/i.test(l + ' ' + (/(?:schrieb|wrote)/i.test(l) ? '' : z[n + 1] ?? ''))) || /^-{3,}\s*(?:Ursprüngliche Nachricht|Original[- ]Message)/i.test(l) || /^(?:Von|From):\s.+@/.test(l) && n > 0); return i <= 0 ? [t.trim(), ''] : [z.slice(0, i).join('\n').trim(), z.slice(i).join('\n').trim()]; }
/** Adressen im Text zeigen, wohin sie wirklich führen */
function mitLinks(t: string): (Node | string)[] { const out: (Node | string)[] = []; let l = 0; for (const m of t.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) { let u: URL; try { u = new URL(m[0].replace(/[.,;:!?]+$/, '')); } catch { continue; } out.push(t.slice(l, m.index), h('a', { class: 'ziel', href: u.href, target: '_blank', rel: 'noreferrer', title: u.href }, u.hostname.replace(/^www\./, ''))); l = m.index + m[0].length; } out.push(t.slice(l)); return out; }
const gross = (g: number) => (g > 1e6 ? `${(g / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(g / 1000))} KB`);

export function briefEl(app: App, b: Brief, o: { frisch?: boolean; betreff?: boolean; wer?: string } = {}): HTMLElement {
  const [neu, alt] = ohneZitat(b.text), lang = neu.length > 900 || neu.split('\n').length > 16, text = h('div', { class: 'text' + (lang ? ' kurz' : '') }, ...mitLinks(neu || 'Ohne Text'));
  const mehr = lang ? h('button', { class: 'mehr', onclick: () => { text.classList.toggle('kurz'); mehr!.textContent = text.classList.contains('kurz') ? 'Ganz lesen' : 'Weniger'; } }, 'Ganz lesen') : null;
  return h('article', { class: `brief ${b.ordner}${o.frisch ? ' frisch' : ''}`, 'data-id': b.id, 'aria-label': `${b.ordner === 'ein' ? 'Von' : 'An'} ${o.wer ?? b.von.n}: ${b.betreff}` }, h('header', {}, o.wer ? h('b', {}, o.wer) : null, h('time', {}, UHR.format(b.created))), o.betreff !== false && b.betreff ? h('h4', {}, b.betreff) : null, text, mehr,
    alt ? h('details', {}, h('summary', {}, 'Früherer Brief'), h('div', { class: 'text' }, ...mitLinks(alt.replace(/^\s*>+ ?/gm, '')))) : null,
    b.anh.length ? h('div', { class: 'anhaenge' }, ...b.anh.map((a, i) => { const k: HTMLButtonElement = h('button', { title: 'Speichern unter …', disabled: !b.uid, onclick: async () => { k.disabled = true; try { if (await app.post.anhang(b, i)) app.ui.toast(`„${firstLine(a.n, 40)}“ ist gespeichert.`); } catch (e) { app.ui.toast((e as Error).message); } k.disabled = false; } }, h('b', {}, a.n || 'Anhang'), h('span', {}, gross(a.g))); return k; })) : null);
}

export class Briefwechsel {
  faden = h('div', { class: 'wechsel', role: 'log', 'aria-label': 'Verlauf' }); schreiben = h('div', { class: 'schreiben' }); private frisch = new Set<string>(); private zahl = SCHRITT; private fuer: string; private offen: (() => void) | null = null;
  constructor(private app: App, private key: string, private kontakt?: Contact, private name = kontakt?.name || key) { this.fuer = key; if (POST_DA()) this.baueSchreiben(); this.male(); }
  private adresse(): string { const c = this.app.store.get(this.key, 'contact'); return c ? (c.email ?? '').trim().toLowerCase() : this.key; }
  /** Faden neu zeichnen, das Schreibfeld bleibt unberührt */
  male(): void {
    const { app } = this, c = app.store.get(this.key, 'contact') ?? this.kontakt, heute = app.today(), briefe = app.post.verlauf(this.key); for (const b of briefe) if (b.neu) this.frisch.add(b.id);
    type Stelle = { t: number; el: (vor?: Stelle) => HTMLElement; b?: Brief }; const alle: Stelle[] = briefe.map((b) => ({ t: b.created, b, el: (v?: Stelle) => briefEl(app, b, { frisch: this.frisch.has(b.id), betreff: !v?.b || kern(v.b.betreff) !== kern(b.betreff) }) }));
    if (c) {
      for (const e of app.store.all('event')) if (!e.repeat && e.day < heute && e.with?.includes(c.id)) alle.push({ t: +new Date(`${e.day}T${e.time ?? '12:00'}`), el: () => h('button', { class: 'dran', onclick: () => app.openEvent(e, e.day) }, icon('tag', 16), h('span', {}, e.title)) });
      const n = c.name.trim().toLowerCase(); if (n.length > 3) for (const x of app.store.all('note')) if (x.text.toLowerCase().includes(n)) alle.push({ t: x.created, el: () => h('button', { class: 'dran notiz-dran', onclick: () => app.ui.focus(x.id) }, h('i', { 'data-c': x.paper }), h('span', {}, firstLine(x.text, 70))) });
    }
    alle.sort((a, b) => a.t - b.t); const da = alle.slice(-this.zahl), out: HTMLElement[] = []; let tag = '';
    if (alle.length > da.length) out.push(h('button', { class: 'aelter', onclick: () => { this.zahl += SCHRITT; const p = this.faden.closest('.karte'), u = p ? p.scrollHeight - p.scrollTop : 0; this.male(); if (p) p.scrollTop = p.scrollHeight - u; } }, 'Ältere zeigen'));
    da.forEach((s, i) => { const d = dayOf(new Date(s.t)); if (d !== tag) { tag = d; out.push(h('h3', { class: 'tagmarke' }, dayWords(d, heute))); } out.push(s.el(da[i - 1])); });
    this.faden.replaceChildren(...out); this.faden.hidden = !da.length;
  }
  private entwurf(): { b: string; t: string } { return this.app.settings().entwuerfe?.[this.fuer] ?? { b: '', t: '' }; }
  private merke(b: string, t: string): void { const { [this.fuer]: _w, ...rest } = this.app.settings().entwuerfe ?? {}; this.app.set({ entwuerfe: t.trim() || b.trim() ? { ...rest, [this.fuer]: { b, t } } : rest }); }
  /** Getipptes sofort festhalten, nicht erst nach der kleinen Pause */
  sichere(): void { this.offen?.(); }
  baueSchreiben(): void {
    this.offen = null; const { app } = this, konten = app.post.mitPost(), an = this.adresse(); this.schreiben.replaceChildren();
    if (!konten.length) { this.schreiben.append(h('button', { class: 'btn', onclick: () => mailDialog(app) }, 'Mail verbinden, um zu schreiben')); return; }
    if (!an) { this.schreiben.append(h('p', { class: 'klein' }, 'Trag oben eine Mailadresse ein, dann kannst du hier schreiben.')); return; }
    const letzter = app.post.verlauf(this.key).at(-1), ew = this.entwurf(), wahl = app.post.kontoFuer(this.key)!, start = letzter?.betreff ? 'Re: ' + kern(letzter.betreff) : '';
    const konto = h('select', { 'aria-label': 'Von welchem Konto' }, ...konten.map((k) => h('option', { value: k.id }, k.mail))); konto.value = wahl.id;
    const betreff = h('input', { class: 'betreff', type: 'text', value: ew.b || start, placeholder: 'Betreff', 'aria-label': 'Betreff', maxlength: 300, autocomplete: 'off' }), text = h('textarea', { rows: 1, value: ew.t, placeholder: `An ${this.name.split(/\s+/)[0]} schreiben`, 'aria-label': `Brief an ${this.name}`, maxlength: 100000 }), err = h('p', { class: 'fehler', role: 'alert' }), go = h('button', { class: 'los', 'aria-label': 'Senden', title: 'Senden (Strg und Enter)' }, icon('hoch', 20));
    let t = 0; const hoch = () => { text.style.height = 'auto'; text.style.height = Math.min(320, text.scrollHeight) + 'px'; form.classList.toggle('schreibt', !!text.value.trim() || document.activeElement === text); }, jetzt = () => { clearTimeout(t); this.offen = null; this.merke(betreff.value === start ? '' : betreff.value, text.value); }, sichern = () => { clearTimeout(t); this.offen = jetzt; t = window.setTimeout(jetzt, 500); };
    const form = h('form', { class: 'bogen', novalidate: true, onsubmit: async (e: Event) => {
      e.preventDefault(); const inhalt = text.value.trim(); if (!inhalt || go.disabled) { text.focus(); return; } clearTimeout(t); this.offen = null; this.merke(betreff.value, text.value); const k = konten.find((x) => x.id === konto.value) ?? wahl, b = betreff.value.trim() || firstLine(inhalt, 60); err.textContent = '';
      const antwort = letzter && kern(b) === kern(letzter.betreff) ? letzter : undefined, ziel = antwort?.ordner === 'ein' && antwort.antwortAn ? antwort.antwortAn : an;
      if (!(await app.gate({ title: `Brief an ${this.name}`, what: `„${b}“\n${inhalt.length > 260 ? inhalt.slice(0, 259).trimEnd() + ' …' : inhalt}`, notIncluded: 'Alles andere in Unyo. Eine Mail ist unterwegs nicht Ende-zu-Ende verschlüsselt.', to: `${ziel}, von ${k.mail}` }))) return;
      go.disabled = true; form.classList.add('fliegt'); try { await app.post.sende(k, { n: this.name.includes('@') ? '' : this.name, a: ziel }, b, inhalt, antwort); this.merke('', ''); this.baueSchreiben(); this.male(); const n = this.faden.querySelector('.brief:last-of-type'); n?.classList.add('gerade'); const p = this.faden.closest('.karte'); if (n && p) p.scrollTop = p.scrollHeight; }
      catch (x) { form.classList.remove('fliegt'); go.disabled = false; err.textContent = x instanceof PostFehler ? x.message : 'Das hat nicht geklappt. Dein Text ist noch da.'; }
    } }, betreff, text, h('div', { class: 'fuss' }, konten.length > 1 ? h('label', {}, 'von ', konto) : h('span', {}, 'von ' + wahl.mail), go), err);
    text.addEventListener('input', () => { hoch(); sichern(); }); betreff.addEventListener('input', sichern); text.addEventListener('focus', hoch); text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
    this.schreiben.append(form); requestAnimationFrame(hoch);
  }
  /** Von der KI oder aus der Zeile vorbereitet; der Mensch liest und sendet */
  setze(betreff: string, text: string): void { this.merke(betreff, text); this.baueSchreiben(); this.schreiben.querySelector('textarea')?.focus(); }
}
