/* Kontakte: links die Liste, rechts eine Karte. Die Karte ist immer beschreibbar; einen Bearbeiten-Modus gibt es nicht. */
import { pruefe } from '../core/pruefe.js';
import { addDays, dayWords, nextOccurrence, timeOf } from '../core/calendar.js';
import { newId, type Contact, type Id } from '../core/model.js';
import type { Ui } from '../core/ports.js';
import type { Mensch } from '../core/post.js';
import { parseVcards } from '../core/vcard.js';
import type { App } from './app.js';
import { briefEl, Briefwechsel } from './briefwechsel.js';
import { firstLine, h, icon } from './dom.js';
import { gruppe, ORDNUNG, ordne, type Ordnung } from '../core/weitergabe.js';
import { grossesBild, istBild, kartenEinlesen, linkEl } from './karten.js';
import { weitergeben } from './weitergabe.js';

const FIELDS: { k: 'firm' | 'role' | 'phone' | 'email' | 'met' | 'mobil' | 'web' | 'adresse'; l: string; type?: string; selten?: true }[] = [{ k: 'firm', l: 'Firma' }, { k: 'role', l: 'Rolle' }, { k: 'phone', l: 'Telefon', type: 'tel' }, { k: 'email', l: 'E-Mail', type: 'email' }, { k: 'mobil', l: 'Mobil', type: 'tel', selten: true }, { k: 'web', l: 'Website', selten: true }, { k: 'adresse', l: 'Adresse', selten: true }, { k: 'met', l: 'Kennengelernt' }];
const RUND = '#rund';
const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export class ContactsView {
  el: HTMLElement; private list: HTMLElement; private card: HTMLElement; private find: HTMLInputElement; private cur: string | null = null; private wechsel: Briefwechsel | null = null;
  constructor(private app: App) {
    this.find = h('input', { type: 'search', placeholder: 'Suchen', 'aria-label': 'Kontakte durchsuchen', oninput: () => this.paintList() });
    this.find.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); const b = this.list.querySelector('button'); if (e.key === 'Enter') b?.click(); else b?.focus(); } });
    this.list = h('div', { class: 'namen', role: 'list' }); this.card = h('div', { class: 'karte' });
    const file = h('input', { type: 'file', accept: '.vcf,text/vcard', hidden: true, onchange: async () => { const f = file.files?.[0]; if (f) this.take(await f.text()); file.value = ''; } });
    this.list.addEventListener('keydown', (e) => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); const bs = [...this.list.querySelectorAll('button')], i = bs.indexOf(document.activeElement as HTMLButtonElement); if (i + d < 0) this.find.focus(); else bs[i + d]?.focus(); });
    this.nach = h('select', { class: 'nach', 'aria-label': 'Ordnen nach', title: 'Ordnen nach', onchange: () => { this.ord = this.nach.value as Ordnung; this.paintList(); } }, ...Object.entries(ORDNUNG).map(([v, l]) => h('option', { value: v }, l)));
    this.datei = () => file.click();
    this.el = h('div', { class: 'kontakte' }, h('div', { class: 'links' }, h('header', {}, h('h2', {}, 'Kontakte'), h('button', { class: 'rund', 'aria-label': 'Karten einlesen', title: 'Karten einlesen', onclick: () => this.einlesen([]) }, icon('karte')), h('button', { class: 'rund', 'aria-label': 'Neuer Kontakt', title: 'Neuer Kontakt', onclick: () => this.add() }, icon('plus'))), h('div', { class: 'suchen' }, icon('suche', 18), this.find, this.nach), this.list, h('div', { class: 'import' }, h('button', { class: 'btn leise', onclick: () => file.click() }, 'Datei übernehmen (.vcf)'), h('button', { class: 'btn leise', onclick: () => weitergeben(this.app, { ordnung: this.ord }) }, 'Weitergeben')), file), this.card);
    this.el.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); this.el.classList.add('drueber'); } }); this.el.addEventListener('dragleave', () => this.el.classList.remove('drueber')); this.el.addEventListener('drop', async (e) => { e.preventDefault(); this.el.classList.remove('drueber'); const fs = [...(e.dataTransfer?.files ?? [])], b = fs.filter(istBild), v = fs.find((x) => /\.vcf$/i.test(x.name)); if (b.length) this.einlesen(b); else if (v) this.take(await v.text()); });
  }
  private ord: Ordnung = 'name'; private nach: HTMLSelectElement;
  tu(w: Parameters<NonNullable<Ui['kontakte']>>[0]): void { if (w.nach) { this.ord = w.nach; this.nach.value = w.nach; this.paintList(); } if (w.tu === 'einlesen') this.einlesen([]); if (w.tu === 'weitergeben') weitergeben(this.app, { ...(w.wer ? { wer: w.wer } : {}), ...(w.nach ? { ordnung: w.nach } : {}), ...(w.ziel ? { ziel: w.ziel } : {}) }); }
  einlesen(fs: File[]): void { kartenEinlesen(this.app, fs, (id) => { this.find.value = ''; if (id) this.cur = id; else { this.ord = 'treffen'; this.nach.value = 'treffen'; } this.render(); }); }
  show(id?: Id): void { if (id) this.cur = id; this.render(); }
  add(p: Partial<Contact> = {}): void { this.sichere(); const leer = this.neu && this.app.store.get(this.neu, 'contact'); if (leer && !Object.keys(p).length && !leer.name && !FIELDS.some((f) => leer[f.k]) && !leer.note) { this.cur = leer.id; this.render(); this.card.querySelector<HTMLElement>('.name')?.focus(); return; }
    const c: Contact = { k: 'contact', id: newId(), created: Date.now(), name: '', ...p }; this.app.store.change('Kontakt angelegt', (t) => t.put(c), 'neu:' + c.id); this.neu = Object.keys(p).length ? null : c.id; this.cur = c.id; this.find.value = ''; this.render(); this.card.querySelector<HTMLElement>('.name')?.focus(); }
  render(): void {
    if (this.card.dataset.id && this.card.dataset.id !== this.cur) this.sichere(); this.raeume(); this.paintList(); const act = document.activeElement as HTMLElement | null;
    if (act && this.card.contains(act) && act.matches('input,textarea,select') && this.card.dataset.id === this.cur) { this.paintMeets(); this.wechsel?.male(); this.gelesen(); return; } // beim Tippen nicht wegziehen
    const jetzt = this.bild(); if ((this.wechsel || this.cur === RUND) && this.card.dataset.id === this.cur && jetzt === this.stand) { this.paintMeets(); this.wechsel?.male(); this.gelesen(); return; } // nur der Faden ist weiter
    this.stand = jetzt; this.paintCard();
  }
  private stand = ''; private offen = new Map<string, () => void>(); private neu: Id | null = null;
  /** Alles Getippte sofort festhalten: vor dem Schließen, Sperren oder Wechseln */
  sichere(): void { const o = [...this.offen.values()]; this.offen.clear(); for (const f of o) f(); this.wechsel?.sichere(); }
  /** Ein Kontakt, in den nie etwas eingetragen wurde, bleibt nicht liegen */
  private raeume(): void {
    const id = this.neu; if (!id || id === this.cur) return; this.neu = null; const c = this.app.store.get(id, 'contact');
    if (c && !FIELDS.some((f) => c[f.k]) && !c.name && !c.note && !this.app.store.all('event').some((e) => e.with?.includes(id)) && !this.app.store.all('bild').some((b) => b.fuer === id)) this.app.store.change('Leerer Kontakt', (t) => t.del(id), 'neu:' + id);
  }
  private bild(): string { return JSON.stringify([this.cur && this.app.store.get(this.cur, 'contact'), this.app.post.mitPost().map((k) => k.id), this.cur === RUND && this.app.post.menschen().rund.length]); }
  private paintList(): void {
    const q = fold(this.find.value.trim()), all = this.app.store.all('contact').filter((c) => !q || q.split(/\s+/).every((w) => fold([c.name, c.firm, c.role, c.email, c.phone, c.met, c.mobil, c.note, c.web, c.adresse].join(' ')).includes(w))); const sort = ordne(all, this.ord), ord = this.ord; let letter = '\u0000';
    const { leute, rund } = this.app.post.menschen(), wartet = q ? [] : leute.filter((m) => m.neu), zuletzt = leute.filter((m) => (q ? !m.kontakt && fold(m.name + ' ' + m.mail).includes(q) : !m.neu)).slice(0, q ? 20 : 6), waehle = (k: string) => () => { this.cur = k; this.render(); };
    const zeile = (m: Mensch) => h('div', { role: 'listitem', class: 'post' + (m.neu ? ' wartet' : '') }, h('i', { 'aria-hidden': 'true' }), h('button', { 'data-id': m.key, 'aria-current': m.key === this.cur ? 'true' : undefined, 'aria-label': m.name + (m.neu ? `, ${m.neu} ungelesen` : ''), onclick: waehle(m.key) }, h('b', {}, m.name, m.neu > 1 ? h('em', {}, String(m.neu)) : null), h('span', {}, m.vorschau)));
    const oben = [...(wartet.length ? [h('h3', {}, 'Wartet auf dich'), ...wartet.map(zeile)] : []), ...(zuletzt.length || (rund.length && !q) ? [h('h3', {}, q ? 'Aus deiner Post' : 'Zuletzt'), ...zuletzt.map(zeile)] : []), ...(rund.length && !q ? [h('div', { role: 'listitem', class: 'post rundpost' }, h('i', { 'aria-hidden': 'true' }), h('button', { 'data-id': RUND, 'aria-current': this.cur === RUND ? 'true' : undefined, onclick: waehle(RUND) }, h('b', {}, 'Rundpost'), h('span', {}, `${rund.length} Newsletter und Werbung`)))] : []), ...((wartet.length || zuletzt.length || rund.length) && all.length ? [h('h3', {}, 'Alle')] : [])];
    const focus = this.list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : null;
    this.list.replaceChildren(...oben, ...sort.flatMap((c) => { const l = ord === 'name' ? fold(c.name).charAt(0).toUpperCase() : gruppe(c, ord), head = l !== letter && !q; letter = l; const titel = ord !== 'name' && head ? h('div', { class: 'gruppe', role: 'presentation' }, h('h3', {}, ord === 'datum' ? dayWords(l, this.app.today()) : l || (ord === 'firma' ? 'Ohne Firma' : 'Ohne Treffen')), l && ord !== 'datum' ? h('button', { 'aria-label': `${l} weitergeben`, title: 'Weitergeben', onclick: () => weitergeben(this.app, { wer: (ord === 'treffen' ? 't:' : 'f:') + l }) }, icon('teilen', 17)) : null) : null; return [titel, h('div', { role: 'listitem', class: head && ord === 'name' ? 'neu' : '' }, h('span', { class: 'buchstabe', 'aria-hidden': 'true' }, head && ord === 'name' ? l : ''), h('button', { 'data-id': c.id, 'aria-current': c.id === this.cur ? 'true' : undefined, onclick: () => { this.cur = c.id; this.render(); } }, h('b', {}, c.name || 'Ohne Namen'), c.firm || c.role ? h('span', {}, c.firm ?? c.role!) : null))].filter((x): x is HTMLDivElement => !!x); }), ...(all.length || oben.length ? [] : [h('p', { class: 'leer' }, q ? 'Niemand gefunden.' : 'Noch niemand hier.')]));
    if (focus) this.list.querySelector<HTMLElement>(`[data-id="${CSS.escape(focus)}"]`)?.focus();
  }
  private paintCard(): void {
    const c = this.cur ? this.app.store.get(this.cur, 'contact') : undefined, gleich = !!this.cur && this.card.dataset.id === this.cur, stand = this.card.scrollTop; this.wechsel = null; if (!c && this.cur && (this.cur === RUND || this.cur.includes('@'))) { this.paintPost(gleich ? stand : -1); return; }
    this.el.classList.toggle('offen', !!c); this.card.classList.remove('nur-post'); this.card.dataset.id = c?.id ?? ''; if (!c) { this.cur = null; this.card.replaceChildren(); return; }
    const sess = newId(), save = (k: keyof Contact, v: string) => { if (!this.app.store.get(c.id, 'contact')) return; const val = k === 'name' ? v.replace(/\s+/g, ' ').trim() : v.trim(); if ((this.app.store.get(c.id, 'contact')![k] ?? '') !== val) this.app.store.change('Kontakt geändert', (t) => t.patch(c.id, 'contact', { [k]: val || (k === 'name' ? '' : undefined) }), `kontakt:${sess}:${k}`); };
    const live = (el: HTMLInputElement | HTMLTextAreaElement, k: keyof Contact) => { let t = 0; const jetzt = () => { clearTimeout(t); this.offen.delete(k); save(k, el.value); }; el.addEventListener('input', () => { clearTimeout(t); this.offen.set(k, jetzt); t = window.setTimeout(jetzt, 350); }); el.addEventListener('change', jetzt); return el; };
    const w = this.wechsel = new Briefwechsel(this.app, c.id, c), bilder = this.app.store.all('bild').filter((b) => b.fuer === c.id), leer = w.faden.hidden || !this.app.post.verlauf(c.id).length;
    this.card.replaceChildren(this.zurueck(), live(h('textarea', { class: 'name gross', rows: 1, value: c.name, placeholder: 'Name', 'aria-label': 'Name', autocomplete: 'off', spellcheck: 'false', maxlength: 200, onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.card.querySelector<HTMLElement>('.felder input')?.focus(); } } }), 'name'),
      h('div', { class: 'tun' }, h('button', { class: 'btn stark', onclick: () => this.app.ui.startCall(c.id) }, icon('anruf', 18), 'Anrufen'), h('button', { class: 'btn', onclick: () => this.app.newEvent({ day: this.app.today(), with: [c.id] }) }, 'Termin'), ...(c.links ?? []).map((l) => linkEl(l))),
      h('details', { class: 'angaben', open: leer }, h('summary', {}, 'Angaben'), h('div', { class: 'felder' }, ...FIELDS.filter((f) => !f.selten || c[f.k]).map((f) => h('label', { class: 'feld' }, h('span', {}, f.l), live(h('input', { type: f.type ?? 'text', value: c[f.k] ?? '', autocomplete: 'off', maxlength: 300 }), f.k))), h('label', { class: 'feld' }, h('span', {}, 'Notiz'), live(h('textarea', { rows: 3, value: c.note ?? '', maxlength: 20000 }), 'note')), FIELDS.some((f) => f.selten && !c[f.k]) ? h('button', { class: 'btn leise', onclick: (e: Event) => { const b = e.currentTarget as HTMLElement; b.before(...FIELDS.filter((f) => f.selten && !c[f.k]).map((f) => h('label', { class: 'feld' }, h('span', {}, f.l), live(h('input', { type: f.type ?? 'text', value: '', autocomplete: 'off', maxlength: 300 }), f.k)))); b.remove(); } }, 'Weitere Felder') : null),
      bilder.length ? h('div', { class: 'foto' }, ...bilder.map((b) => h('button', { 'aria-label': 'Foto der Karte ansehen', onclick: () => grossesBild(b.daten) }, h('img', { src: b.daten, alt: 'Foto der Karte' })))) : null,
      h('button', { class: 'btn leise', onclick: () => this.remove(c) }, 'Kontakt löschen')), w.faden, h('div', { class: 'treffen' }), w.schreiben); this.paintMeets(); this.rolle(gleich ? stand : -1, !leer); this.gelesen();
  }
  private zurueck(): HTMLElement { return h('button', { class: 'zurueck', onclick: () => { this.cur = null; this.render(); } }, icon('links'), 'Alle'); }
  private rolle(stand: number, unten: boolean): void { if (stand >= 0) this.card.scrollTop = stand; else if (unten) { const f = this.card.querySelector('.brief.frisch'); if (f) f.scrollIntoView({ block: 'start' }); else this.card.scrollTop = this.card.scrollHeight; } else this.card.scrollTop = 0; }
  /** Offen angesehen heißt gelesen, auch beim Anbieter */
  private gelesen(): void { if (this.cur && this.cur !== RUND && this.card.offsetParent && !document.hidden) { const u = this.app.post.verlauf(this.cur).filter((b) => b.neu); if (u.length) setTimeout(() => this.app.post.lies(u), 600); } }
  /** Jemand, der nur eine Adresse ist, oder die Rundpost */
  private paintPost(stand: number): void {
    const { leute, rund } = this.app.post.menschen(), m = leute.find((x) => x.key === this.cur); this.el.classList.add('offen'); this.card.classList.add('nur-post'); this.card.dataset.id = this.cur!;
    if (this.cur === RUND) { this.card.replaceChildren(this.zurueck(), h('h2', { class: 'gross' }, 'Rundpost'), h('div', { class: 'wechsel flach' }, ...rund.slice(0, 60).map((b) => { const x = h('details', {}, h('summary', {}, h('b', {}, b.von.n || b.von.a), h('span', {}, b.betreff))); x.addEventListener('toggle', () => { if (x.open && !x.querySelector('.brief')) { x.append(briefEl(this.app, b, { betreff: false })); this.app.post.lies([b]); } }); return x; }))); this.rolle(stand, false); return; }
    const key = this.cur!, name = m?.name ?? key, w = this.wechsel = new Briefwechsel(this.app, key, undefined, name);
    this.card.replaceChildren(this.zurueck(), h('h2', { class: 'gross' }, name), h('p', { class: 'modus' }, key), h('div', { class: 'tun' }, h('button', { class: 'btn', onclick: () => { w.sichere(); const id = newId(); this.app.store.change('Kontakt angelegt', (t) => t.put({ k: 'contact', id, created: Date.now(), name: name === key ? '' : name, email: key })); const { [key]: ew, ...rest } = this.app.settings().entwuerfe ?? {}; if (ew) this.app.set({ entwuerfe: { ...rest, [id]: ew } }); this.cur = id; this.render(); } }, 'Zu den Kontakten')), w.faden, w.schreiben); this.rolle(stand, true); this.gelesen();
  }
  /** Brief an diese Person vorbereiten */
  schreibe(key: string, betreff: string, text: string): void { this.cur = key; this.render(); this.wechsel?.setze(betreff, text); }
  private paintMeets(): void {
    const box = this.card.querySelector('.treffen'); if (!box || !this.cur) return; const today = this.app.today(), next = this.app.store.all('event').filter((e) => e.with?.includes(this.cur!)).flatMap((e) => { const over = !!e.time && e.time < timeOf(this.app.now()), d = nextOccurrence(e, over ? addDays(today, 1) : today); return d ? [{ e, d }] : []; }).sort((a, b) => (a.d + (a.e.time ?? '')).localeCompare(b.d + (b.e.time ?? ''))).slice(0, 5);
    box.replaceChildren(...(next.length ? [h('h3', {}, 'Als Nächstes'), ...next.map(({ e, d }) => h('button', { onclick: () => this.app.openEvent(e, d) }, h('span', {}, dayWords(d, today) + (e.time ? ' ' + e.time : '')), h('b', {}, e.title)))] : []));
  }
  private remove(c: Contact): void { this.app.store.change('Kontakt gelöscht', (t) => { t.del(c.id); for (const b of this.app.store.all('bild')) if (b.fuer === c.id) t.del(b.id); for (const e of this.app.store.all('event')) if (e.with?.includes(c.id)) { const w = e.with.filter((x) => x !== c.id); t.patch(e.id, 'event', { with: w.length ? w : undefined }); } }); this.cur = null; this.render(); this.app.ui.toast(`${firstLine(c.name, 28) || 'Kontakt'} gelöscht`, { label: 'Rückgängig', run: () => this.app.undo() }); }
  /** Datei mit Kontakten wählen */ datei: () => void = () => {};
  private take(text: string): void {
    const found = parseVcards(text), have = new Set(this.app.store.all('contact').map((c) => fold(c.name) + '|' + fold(c.email ?? '') + '|' + (c.phone ?? '').replace(/\D/g, ''))), fresh = found.filter((c) => { const k = fold(c.name) + '|' + fold(c.email ?? '') + '|' + (c.phone ?? '').replace(/\D/g, ''); if (have.has(k)) return false; have.add(k); return true; });
    if (!found.length) { this.app.ui.toast('In dieser Datei sind keine Kontakte. Gebraucht wird eine .vcf-Datei.'); return; }
    if (fresh.length) this.app.store.change('Kontakte übernommen', (t) => { for (const c of fresh) { const e = pruefe({ ...c, k: 'contact', id: newId(), created: Date.now() }); if (e) t.put(e); } });
    this.app.ui.toast(`${fresh.length} übernommen${found.length > fresh.length ? `, ${found.length - fresh.length} waren schon da` : ''}`, fresh.length ? { label: 'Rückgängig', run: () => this.app.undo() } : undefined);
  }
}

