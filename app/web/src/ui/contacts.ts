/* Kontakte: links die Liste, rechts eine Karte. Die Karte ist immer beschreibbar; einen Bearbeiten-Modus gibt es nicht. */
import { pruefe } from '../core/pruefe.js';
import { addDays, dayWords, nextOccurrence, timeOf } from '../core/calendar.js';
import { newId, type Contact, type Id } from '../core/model.js';
import type { App } from './app.js';
import { firstLine, h, icon } from './dom.js';

const FIELDS: { k: 'firm' | 'role' | 'phone' | 'email' | 'met'; l: string; type?: string }[] = [{ k: 'firm', l: 'Firma' }, { k: 'role', l: 'Rolle' }, { k: 'phone', l: 'Telefon', type: 'tel' }, { k: 'email', l: 'E-Mail', type: 'email' }, { k: 'met', l: 'Kennengelernt' }];
const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export class ContactsView {
  el: HTMLElement; private list: HTMLElement; private card: HTMLElement; private find: HTMLInputElement; private cur: Id | null = null;
  constructor(private app: App) {
    this.find = h('input', { type: 'search', placeholder: 'Suchen', 'aria-label': 'Kontakte durchsuchen', oninput: () => this.paintList() });
    this.find.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); const b = this.list.querySelector('button'); if (e.key === 'Enter') b?.click(); else b?.focus(); } });
    this.list = h('div', { class: 'namen', role: 'list' }); this.card = h('div', { class: 'karte' });
    const file = h('input', { type: 'file', accept: '.vcf,text/vcard', hidden: true, onchange: async () => { const f = file.files?.[0]; if (f) this.take(await f.text()); file.value = ''; } });
    this.list.addEventListener('keydown', (e) => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); const bs = [...this.list.querySelectorAll('button')], i = bs.indexOf(document.activeElement as HTMLButtonElement); if (i + d < 0) this.find.focus(); else bs[i + d]?.focus(); });
    this.el = h('div', { class: 'kontakte' }, h('div', { class: 'links' }, h('header', {}, h('h2', {}, 'Kontakte'), h('button', { class: 'rund', 'aria-label': 'Neuer Kontakt', title: 'Neuer Kontakt', onclick: () => this.add() }, icon('plus'))), h('div', { class: 'suchen' }, icon('suche', 18), this.find), this.list, h('button', { class: 'btn leise import', onclick: () => file.click() }, 'Datei übernehmen (.vcf)'), file), this.card);
  }
  show(id?: Id): void { if (id) this.cur = id; this.render(); }
  add(p: Partial<Contact> = {}): void { const c: Contact = { k: 'contact', id: newId(), created: Date.now(), name: '', ...p }; this.app.store.change('Kontakt angelegt', (t) => t.put(c)); this.cur = c.id; this.find.value = ''; this.render(); this.card.querySelector<HTMLInputElement>('.name')?.focus(); }
  render(): void {
    this.paintList(); const act = document.activeElement as HTMLElement | null;
    if (act && this.card.contains(act) && act.matches('input,textarea') && this.card.dataset.id === this.cur) { this.paintMeets(); return; } // beim Tippen nicht wegziehen
    this.paintCard();
  }
  private paintList(): void {
    const q = fold(this.find.value.trim()), all = this.app.store.all('contact').filter((c) => !q || q.split(/\s+/).every((w) => fold([c.name, c.firm, c.role, c.email, c.phone, c.met].join(' ')).includes(w))).sort((a, b) => (a.name || '~').localeCompare(b.name || '~', 'de')); let letter = '';
    const focus = this.list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : null;
    this.list.replaceChildren(...all.map((c) => { const l = fold(c.name).charAt(0).toUpperCase(), head = l !== letter && !q; letter = l; return h('div', { role: 'listitem', class: head ? 'neu' : '' }, h('span', { class: 'buchstabe', 'aria-hidden': 'true' }, head ? l : ''), h('button', { 'data-id': c.id, 'aria-current': c.id === this.cur ? 'true' : undefined, onclick: () => { this.cur = c.id; this.render(); } }, h('b', {}, c.name || 'Ohne Namen'), c.firm || c.role ? h('span', {}, c.firm ?? c.role!) : null)); }), ...(all.length ? [] : [h('p', { class: 'leer' }, q ? 'Niemand gefunden.' : 'Noch niemand hier.')]));
    if (focus) this.list.querySelector<HTMLElement>(`[data-id="${CSS.escape(focus)}"]`)?.focus();
  }
  private paintCard(): void {
    const c = this.cur ? this.app.store.get(this.cur, 'contact') : undefined; this.el.classList.toggle('offen', !!c); this.card.dataset.id = c?.id ?? ''; if (!c) { this.cur = null; this.card.replaceChildren(); return; }
    const sess = newId(), save = (k: keyof Contact, v: string) => { if (!this.app.store.get(c.id, 'contact')) return; const val = v.trim(); if ((this.app.store.get(c.id, 'contact')![k] ?? '') !== val) this.app.store.change('Kontakt geändert', (t) => t.patch(c.id, 'contact', { [k]: val || (k === 'name' ? '' : undefined) }), `kontakt:${sess}:${k}`); };
    const live = (el: HTMLInputElement | HTMLTextAreaElement, k: keyof Contact) => { let t = 0; el.addEventListener('input', () => { clearTimeout(t); t = window.setTimeout(() => save(k, el.value), 350); }); el.addEventListener('change', () => { clearTimeout(t); save(k, el.value); }); return el; };
    this.card.replaceChildren(h('button', { class: 'zurueck', onclick: () => { this.cur = null; this.render(); } }, icon('links'), 'Alle'), live(h('input', { class: 'name gross', value: c.name, placeholder: 'Name', 'aria-label': 'Name', autocomplete: 'off', maxlength: 200 }), 'name'),
      h('div', { class: 'tun' }, h('button', { class: 'btn stark', onclick: () => this.app.ui.startCall(c.id) }, icon('anruf', 18), 'Anrufen'), h('button', { class: 'btn', onclick: () => this.app.newEvent({ day: this.app.today(), with: [c.id] }) }, 'Termin')),
      h('div', { class: 'felder' }, ...FIELDS.map((f) => h('label', { class: 'feld' }, h('span', {}, f.l), live(h('input', { type: f.type ?? 'text', value: c[f.k] ?? '', autocomplete: 'off', maxlength: 300 }), f.k))), h('label', { class: 'feld' }, h('span', {}, 'Notiz'), live(h('textarea', { rows: 3, value: c.note ?? '', maxlength: 20000 }), 'note'))),
      h('div', { class: 'treffen' }), h('button', { class: 'btn leise', onclick: () => this.remove(c) }, 'Kontakt löschen')); this.paintMeets();
  }
  private paintMeets(): void {
    const box = this.card.querySelector('.treffen'); if (!box || !this.cur) return; const today = this.app.today(), next = this.app.store.all('event').filter((e) => e.with?.includes(this.cur!)).flatMap((e) => { const over = !!e.time && e.time < timeOf(this.app.now()), d = nextOccurrence(e, over ? addDays(today, 1) : today); return d ? [{ e, d }] : []; }).sort((a, b) => (a.d + (a.e.time ?? '')).localeCompare(b.d + (b.e.time ?? ''))).slice(0, 5);
    box.replaceChildren(...(next.length ? [h('h3', {}, 'Als Nächstes'), ...next.map(({ e, d }) => h('button', { onclick: () => this.app.openEvent(e, d) }, h('span', {}, dayWords(d, today) + (e.time ? ' ' + e.time : '')), h('b', {}, e.title)))] : []));
  }
  private remove(c: Contact): void { this.app.store.change('Kontakt gelöscht', (t) => { t.del(c.id); for (const e of this.app.store.all('event')) if (e.with?.includes(c.id)) { const w = e.with.filter((x) => x !== c.id); t.patch(e.id, 'event', { with: w.length ? w : undefined }); } }); this.cur = null; this.render(); this.app.ui.toast(`${firstLine(c.name, 28) || 'Kontakt'} gelöscht`, { label: 'Rückgängig', run: () => this.app.undo() }); }
  private take(text: string): void {
    const found = parseVcards(text), have = new Set(this.app.store.all('contact').map((c) => fold(c.name) + '|' + fold(c.email ?? '') + '|' + (c.phone ?? '').replace(/\D/g, ''))), fresh = found.filter((c) => { const k = fold(c.name) + '|' + fold(c.email ?? '') + '|' + (c.phone ?? '').replace(/\D/g, ''); if (have.has(k)) return false; have.add(k); return true; });
    if (!found.length) { this.app.ui.toast('In dieser Datei sind keine Kontakte. Gebraucht wird eine .vcf-Datei.'); return; }
    if (fresh.length) this.app.store.change('Kontakte übernommen', (t) => { for (const c of fresh) { const e = pruefe({ ...c, k: 'contact', id: newId(), created: Date.now() }); if (e) t.put(e); } });
    this.app.ui.toast(`${fresh.length} übernommen${found.length > fresh.length ? `, ${found.length - fresh.length} waren schon da` : ''}`, fresh.length ? { label: 'Rückgängig', run: () => this.app.undo() } : undefined);
  }
}

/** Liest vCard 2.1–4.0: Name, Firma, Rolle, erste Telefonnummer und E-Mail, Notiz */
export function parseVcards(text: string): (Pick<Contact, 'name'> & Partial<Contact>)[] {
  const un = (v: string) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim(), out: (Pick<Contact, 'name'> & Partial<Contact>)[] = [];
  const quoted = (v: string) => { const b: number[] = []; for (let i = 0; i < v.length; i++) if (v[i] === '=' && /^[0-9a-f]{2}$/i.test(v.slice(i + 1, i + 3))) { b.push(parseInt(v.slice(i + 1, i + 3), 16)); i += 2; } else b.push(...new TextEncoder().encode(v[i]!)); return new TextDecoder().decode(new Uint8Array(b)); };
  for (const card of text.replace(/=\r?\n/g, '').replace(/\r?\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1)) {
    const c: Partial<Contact> = {}; let n = '';
    for (const line of card.split(/\r?\n/)) {
      const m = /^(?:[\w-]+\.)?([\w-]+)((?:;[^:]*)?):(.*)$/.exec(line); if (!m) continue; const k = m[1]!.toUpperCase(), raw = /QUOTED-PRINTABLE/i.test(m[2]!) ? quoted(m[3]!) : m[3]!, v = un(raw); if (!v) continue;
      if (k === 'FN') c.name = v; else if (k === 'N') n = raw.split(/(?<!\\);/).map(un).slice(0, 2).reverse().filter(Boolean).join(' '); else if (k === 'ORG') c.firm ??= un(raw.split(/(?<!\\);/)[0]!); else if (k === 'TITLE' || k === 'ROLE') c.role ??= v; else if (k === 'TEL') c.phone ??= v.replace(/^tel:/i, ''); else if (k === 'EMAIL') c.email ??= v; else if (k === 'NOTE') c.note ??= v;
    }
    const name = c.name || n || c.firm || c.email; if (name) out.push({ ...c, name });
  }
  return out;
}
