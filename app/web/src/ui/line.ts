/* Die eine Zeile: ein Zettel, der aus dem oberen Rand kommt. Suchen, anlegen, ändern, fragen. Antworten stehen auf demselben Zettel. */
import type { Id } from '../core/model.js';
import type { Assistant, Reply } from '../core/ports.js';
import type { App } from './app.js';
import { firstLine, h, icon } from './dom.js';

export class Line {
  el: HTMLElement; input: HTMLInputElement; private list: HTMLElement; private out: HTMLElement; private run: AbortController | null = null; private pick = -1; private sugg: { label: string; text: string }[] = []; private past: string[] = []; private at = -1;
  constructor(private app: App, private ai: Assistant, plus: HTMLElement) {
    this.input = h('input', { type: 'text', class: 'frag', placeholder: 'Suchen oder eintragen', 'aria-label': 'Suchen oder eintragen', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'vorschlaege', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', maxlength: 4000, 'aria-keyshortcuts': 'Control+K Meta+K' });
    this.list = h('div', { class: 'vorschlaege', id: 'vorschlaege', role: 'listbox', 'aria-label': 'Vorschläge', hidden: true }); this.out = h('div', { class: 'antwort', role: 'status', 'aria-live': 'polite', hidden: true });
    const form = h('form', { onsubmit: (e: Event) => { e.preventDefault(); void this.ask(this.pick >= 0 ? this.sugg[this.pick]!.text : this.input.value); } }, this.input, h('button', { class: 'senden', 'aria-label': 'Absenden', tabindex: -1 }, icon('hoch', 18)));
    this.el = h('div', { class: 'zeile' }, h('div', { class: 'zeile-kopf' }, form, plus), this.list, this.out);
    this.input.addEventListener('input', () => { this.at = -1; this.suggest(); }); this.input.addEventListener('focus', () => this.suggest());
    this.el.addEventListener('focusout', (e) => { if (!this.el.contains(e.relatedTarget as Node)) this.hideList(); });
    this.input.addEventListener('keydown', (e) => {
      const n = this.sugg.length, open = !this.list.hidden;
      if (e.key === 'ArrowDown' && open && n) { e.preventDefault(); this.mark((this.pick + 1) % n); }
      else if (e.key === 'ArrowUp' && open && this.pick >= 0) { e.preventDefault(); this.mark(this.pick - 1); }
      else if (e.key === 'ArrowUp' && (!this.input.value || this.at >= 0) && this.past.length) { e.preventDefault(); this.at = Math.min(this.at + 1, this.past.length - 1); this.input.value = this.past[this.at]!; }
      else if (e.key === 'Tab' && open && this.pick >= 0) { e.preventDefault(); this.input.value = this.sugg[this.pick]!.text; this.suggest(); }
    });
    this.el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (this.run) { this.run.abort(); return; } if (!this.list.hidden && this.input.value) { this.hideList(); return; } this.close(); });
    addEventListener('pointerdown', (e) => { if (!this.run && !this.out.hidden && !this.out.querySelector('[data-offen]') && !this.el.contains(e.target as Node) && !(e.target as Element).closest('dialog,.meldung')) this.clear(); }, true);
  }
  focus(): void { this.input.focus(); this.input.select(); }
  private close(): void { this.clear(); this.input.value = ''; this.hideList(); this.input.blur(); document.querySelector<HTMLElement>('.flaeche')?.focus({ preventScroll: true, focusVisible: false }); }
  private clear(): void { this.out.hidden = true; this.out.replaceChildren(); this.el.classList.remove('offen'); }
  private hideList(): void { this.list.hidden = true; this.pick = -1; this.input.setAttribute('aria-expanded', 'false'); this.input.removeAttribute('aria-activedescendant'); }
  private suggest(): void {
    const v = this.input.value.trim(); let s: { label: string; text: string }[] = []; if (v) try { s = this.ai.suggest(this.input.value).slice(0, 6); } catch { /* ohne Vorschläge weiter */ }
    this.sugg = s; this.pick = -1; if (!s.length) { this.hideList(); return; } if (!this.out.hidden) this.clear();
    this.list.replaceChildren(...s.map((x, i) => h('div', { role: 'option', id: 'v' + i, 'aria-selected': 'false', onpointerdown: (e: Event) => { e.preventDefault(); void this.ask(x.text); } }, x.label))); this.list.hidden = false; this.input.setAttribute('aria-expanded', 'true');
  }
  private mark(i: number): void { this.pick = i; [...this.list.children].forEach((c, j) => c.setAttribute('aria-selected', String(i === j))); if (i >= 0) this.input.setAttribute('aria-activedescendant', 'v' + i); else this.input.removeAttribute('aria-activedescendant'); }

  async ask(text: string): Promise<void> {
    text = text.trim(); if (!text) return; this.run?.abort(); const run = (this.run = new AbortController()); this.hideList(); if (this.past[0] !== text) this.past.unshift(text); this.at = -1; this.input.value = text; this.input.select();
    const wait = setTimeout(() => this.show([h('p', { class: 'denkt' }, 'Einen Moment …'), this.acts([['Abbrechen', () => run.abort()]])]), 350);
    try { const r = await this.ai.ask(text, run.signal, (t) => { clearTimeout(wait); if (this.run === run) this.show([h('p', {}, t)]); }); clearTimeout(wait); if (this.run === run) { this.run = null; this.reply(r); } }
    catch { clearTimeout(wait); if (this.run === run) { this.run = null; this.show([h('p', {}, run.signal.aborted ? 'Abgebrochen. Es wurde nichts geändert.' : 'Das hat nicht geklappt. Es wurde nichts geändert.')]); } }
  }
  private show(kids: (HTMLElement | null)[]): void { this.out.replaceChildren(...kids.filter((k): k is HTMLElement => !!k)); this.out.hidden = false; this.el.classList.add('offen'); }
  private acts(a: [string, () => void, boolean?][]): HTMLElement { return h('div', { class: 'knoepfe' }, ...a.map(([l, f, strong]) => h('button', { class: 'btn' + (strong ? ' stark' : ''), onclick: f }, l))); }
  private reply(r: Reply): void {
    const text = h('p', {}, r.text);
    if (r.kind === 'done') { this.input.value = ''; this.show([text, this.refs(r.refs), r.fest ? null : this.acts([['Rückgängig', () => { this.app.undo(); this.show([h('p', {}, 'Rückgängig gemacht.')]); }]])]); }
    else if (r.kind === 'answer') this.show([text, this.refs(r.refs)]);
    else if (r.kind === 'confirm') { this.show([text, this.acts([['Ja', () => void this.follow(r.run), true], ['Nein', () => { this.show([h('p', {}, 'Nichts geändert.')]); this.input.focus(); }]])]); this.out.firstElementChild!.setAttribute('data-offen', ''); this.out.querySelectorAll('button')[1]?.focus(); }
    else if (r.kind === 'choose') { this.show([text, h('div', { class: 'wahl' }, ...r.options.map((o) => h('button', { class: 'btn', onclick: () => void this.follow(o.run) }, o.label)))]); this.out.firstElementChild!.setAttribute('data-offen', ''); this.out.querySelector('button')?.focus(); }
    else this.show([text]);
  }
  private async follow(run: () => Promise<Reply>): Promise<void> { this.input.focus(); try { this.reply(await run()); } catch { this.show([h('p', {}, 'Das hat nicht geklappt. Es wurde nichts geändert.')]); } }
  private refs(ids?: Id[]): HTMLElement | null {
    const s = this.app.store, seen = [...new Set(ids ?? [])].flatMap((id) => { const e = s.entities().find((x) => x.id === id); if (!e || e.k === 'log' || e.k === 'settings' || e.k === 'konto' || e.k === 'brief' || e.k === 'bild') return []; return [{ id, label: firstLine(e.k === 'note' || e.k === 'task' ? e.text : e.k === 'contact' ? e.name : e.title, 44) || 'Ohne Titel' }]; }).slice(0, 8);
    return seen.length ? h('div', { class: 'treffer' }, ...seen.map((x) => h('button', { onclick: () => { this.clear(); this.app.ui.focus(x.id); } }, x.label))) : null;
  }
}
