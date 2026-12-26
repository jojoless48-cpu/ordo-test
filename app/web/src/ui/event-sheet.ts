/* Blatt für einen Termin. Schließen heißt behalten; zurück geht es immer mit „Rückgängig“. */
import { changeEvent, dayWords, deleteEvent, minutesOf, repeatWords, weekday, type EventPatch, type Scope } from '../core/calendar.js';
import { newId, type Day, type Event as Ev, type Id, type Repeat } from '../core/model.js';
import type { App } from './app.js';
import { chooseBox, dialog, firstLine, h, icon } from './dom.js';

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 480];
export const durationWords = (m: number) => (m < 60 ? `${m} Min.` : m % 60 ? `${Math.floor(m / 60)} Std. ${m % 60} Min.` : `${m / 60} Std.`);
const RHYTHMS: { id: string; name: string; r: (d: Day) => Repeat | undefined }[] = [
  { id: 'nie', name: 'Nie', r: () => undefined }, { id: 'tag', name: 'Jeden Tag', r: () => ({ unit: 'day', every: 1 }) }, { id: 'werktags', name: 'Werktags', r: () => ({ unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] }) },
  { id: 'woche', name: 'Jede Woche', r: () => ({ unit: 'week', every: 1 }) }, { id: 'woche2', name: 'Alle zwei Wochen', r: () => ({ unit: 'week', every: 2 }) }, { id: 'monat', name: 'Jeden Monat', r: () => ({ unit: 'month', every: 1 }) }, { id: 'quartal', name: 'Alle drei Monate', r: () => ({ unit: 'month', every: 3 }) }, { id: 'jahr', name: 'Jedes Jahr', r: () => ({ unit: 'month', every: 12 }) }];
const shape = (r: Repeat | undefined, d: Day) => (r ? `${r.unit}${r.every}${r.unit === 'week' ? [...(r.weekdays?.length ? r.weekdays : [weekday(d)])].sort().join('') : ''}` : '');
export const askScope = (title: string) => chooseBox<Scope>(title, [{ label: 'Nur diesen', value: 'one' }, { label: 'Diesen und alle danach', value: 'from' }, { label: 'Alle', value: 'all' }]);

/** Aus einem verbundenen Kalender: ansehen ja, ändern dort */
function nurLesen(app: App, e: Ev, day: Day): void { const d = dialog('termin', e.title, [h('h2', {}, e.title), h('p', {}, [dayWords(day, app.today()), e.time, e.time ? durationWords(e.mins) : 'ganztägig', e.place].filter(Boolean).join(', ')), e.note ? h('p', { class: 'fremdnotiz' }, e.note) : null, h('p', { class: 'klein' }, `Kommt aus ${app.store.get(e.konto!, 'konto')?.mail ?? 'einem verbundenen Kalender'} und lässt sich nur dort ändern.`), h('div', { class: 'knoepfe' }, h('button', { class: 'btn stark', onclick: () => d.close() }, 'Schließen'))]); }
export function eventSheet(app: App, e: Ev | null, day: Day, preset: Partial<Ev> = {}): void {
  if (e?.konto) { nurLesen(app, e, day); return; }
  const s = app.store, cur: Ev = e ?? { k: 'event', id: newId(), created: Date.now(), title: '', day, mins: 60, ...preset };
  const withIds = new Set<Id>(cur.with ?? []); let gone = false;
  const title = h('textarea', { class: 'gross', rows: 1, placeholder: 'Was steht an?', 'aria-label': 'Titel', value: cur.title, maxlength: 300 });
  title.addEventListener('keydown', (k) => { if (k.key === 'Enter') { k.preventDefault(); d.close(); } });
  const date = h('input', { type: 'date', value: e?.repeat ? day : cur.day, required: true }), time = h('input', { type: 'time', value: cur.time ?? '', step: 300 });
  const dur = h('select', {}, ...[...new Set([...DURATIONS, cur.mins])].sort((a, b) => a - b).map((m) => h('option', { value: String(m) }, durationWords(m)))); dur.value = String(cur.mins);
  const known = RHYTHMS.find((r) => shape(r.r(cur.day), cur.day) === shape(cur.repeat, cur.day)), rhythm = h('select', {}, ...RHYTHMS.map((r) => h('option', { value: r.id }, r.name)), known ? null : h('option', { value: 'eigen' }, repeatWords({ ...cur, repeat: { ...cur.repeat!, until: undefined } }))); rhythm.value = known?.id ?? 'eigen';
  const until = h('input', { type: 'date', value: cur.repeat?.until ?? '' }), untilRow = h('label', { class: 'feld' }, h('span', {}, 'Bis'), until), durRow = h('label', { class: 'feld' }, h('span', {}, 'Dauer'), dur);
  const sync = () => { untilRow.hidden = rhythm.value === 'nie'; durRow.hidden = !time.value; until.min = e?.repeat ? e.day : date.value; }; rhythm.addEventListener('change', sync); time.addEventListener('input', sync); date.addEventListener('input', sync); sync();
  const place = h('input', { type: 'text', value: cur.place ?? '', placeholder: 'Ort', maxlength: 300 }), note = h('textarea', { rows: 3, value: cur.note ?? '', placeholder: 'Notiz', maxlength: 20000 });
  const people = h('div', { class: 'leute' }), names = h('datalist', { id: 'leute-' + cur.id }), who = h('input', { type: 'text', list: 'leute-' + cur.id, placeholder: 'Name', 'aria-label': 'Person dazu' });
  const paint = () => {
    const cs = s.all('contact').sort((a, b) => a.name.localeCompare(b.name, 'de')); names.replaceChildren(...cs.filter((c) => !withIds.has(c.id)).map((c) => h('option', { value: c.name })));
    people.replaceChildren(...[...withIds].map((id) => { const c = s.get(id, 'contact'); return c ? h('span', { class: 'dabei' }, h('button', { onclick: () => { d.close(); app.ui.show({ view: 'kontakte', id }); } }, c.name), h('button', { class: 'ab', 'aria-label': c.name + ' entfernen', onclick: () => { withIds.delete(id); paint(); who.focus(); } }, icon('weg', 14))) : null; }).filter((x): x is HTMLSpanElement => !!x), who);
  };
  const addWho = (force: boolean) => { const v = who.value.trim().toLowerCase(); if (!v) return; const all = s.all('contact'), c = all.find((x) => x.name.toLowerCase() === v) ?? (force ? all.find((x) => x.name.toLowerCase().includes(v)) : undefined); if (c) { withIds.add(c.id); who.value = ''; paint(); who.focus(); } };
  who.addEventListener('input', () => addWho(false)); who.addEventListener('keydown', (k) => { if (k.key === 'Enter') { k.preventDefault(); addWho(true); } }); paint();

  const patch = (): EventPatch => {
    const dd = date.value || cur.day, rule = rhythm.value === 'eigen' ? cur.repeat : known && rhythm.value === known.id ? cur.repeat : RHYTHMS.find((r) => r.id === rhythm.value)?.r(dd);
    const rep = rule && (({ until: _u, ...r }) => ({ ...r, ...(until.value ? { until: until.value < (e?.repeat ? e.day : dd) ? (e?.repeat ? e.day : dd) : until.value } : {}) }))(rule);
    return { title: title.value.replace(/\n/g, ' ').trim() || 'Termin', day: dd, time: time.value || undefined, mins: +dur.value, repeat: rep, place: place.value.trim() || undefined, note: note.value.trim() || undefined, with: withIds.size ? [...withIds] : undefined };
  };
  const save = async () => {
    if (gone) return; const p = patch();
    if (!e) { if (!title.value.trim() && !note.value.trim()) return; s.change('Termin angelegt', (t) => t.put(Object.fromEntries(Object.entries({ ...cur, ...p }).filter(([, v]) => v !== undefined)) as unknown as Ev)); if (p.day !== app.today()) app.ui.toast(`Termin ${dayWords(p.day!, app.today())}${p.time ? ' um ' + p.time : ''} angelegt`, { label: 'Rückgängig', run: () => app.undo() }); return; }
    const base = { ...e, day } as unknown as Record<string, unknown>, diff = Object.entries(p).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(k === 'with' && !e.with?.length ? undefined : base[k])); if (!diff.length || !s.get(e.id, 'event')) return;
    const c = Object.fromEntries(diff) as EventPatch, scope: Scope | null = !e.repeat ? 'one' : 'repeat' in c ? (c.repeat && c.repeat.until !== e.repeat.until && shape(c.repeat, day) === shape(e.repeat, day) ? 'all' : 'from') : await askScope('Welche Termine ändern?');
    if (!scope) { app.ui.toast('Nichts geändert'); return; }
    s.change('Termin geändert', (t) => changeEvent(t, s.get(e.id, 'event')!, day, scope, { ...c, ...(e.repeat && !('day' in c) ? {} : { day: p.day }) })); app.ui.toast('Termin geändert', { label: 'Rückgängig', run: () => app.undo() });
  };
  const del = async () => { if (!e) { gone = true; d.close(); return; } const scope = e.repeat ? await askScope('Welche Termine löschen?') : 'all'; if (!scope) return; gone = true; d.close(); s.change('Termin gelöscht', (t) => deleteEvent(t, s.get(e.id, 'event')!, day, scope)); app.ui.toast(`„${firstLine(e.title, 28)}“ gelöscht`, { label: 'Rückgängig', run: () => app.undo() }); };
  const field = (l: string, el: HTMLElement) => h('label', { class: 'feld' }, h('span', {}, l), el);
  const d = dialog('termin', e ? 'Termin' : 'Neuer Termin', [title, h('div', { class: 'felder' }, field('Tag', date), field('Uhrzeit', time), durRow, field('Wiederholt', rhythm), untilRow, h('div', { class: 'feld' }, h('span', {}, 'Mit'), people), names, field('Ort', place), field('Notiz', note)),
    h('div', { class: 'knoepfe' }, h('button', { class: 'btn leise', onclick: del }, e ? 'Löschen' : 'Verwerfen'), h('button', { class: 'btn stark', onclick: () => d.close() }, 'Fertig'))], () => void save());
  const grow = () => { title.style.height = 'auto'; title.style.height = title.scrollHeight + 'px'; }; title.addEventListener('input', grow); grow(); if (!e) title.focus(); else (d.el.querySelector('.stark') as HTMLElement).focus();
}
/** Termin auf einen anderen Tag oder eine andere Zeit legen; fragt bei Serien nach */
export async function moveEvent(app: App, e: Ev, day: Day, p: EventPatch): Promise<void> {
  if (e.konto) { app.ui.toast('Dieser Termin kommt aus einem verbundenen Kalender und lässt sich nur dort verschieben.'); return; }
  const same = (p.day ?? day) === day && (p.time ?? e.time) === e.time && (p.mins ?? e.mins) === e.mins && !('time' in p && !p.time && e.time); if (same) return;
  const scope = e.repeat ? await askScope('Welche Termine ändern?') : 'one'; const cur = app.store.get(e.id, 'event'); if (!scope || !cur) return;
  app.store.change('Termin verschoben', (t) => changeEvent(t, cur, day, scope, p)); const d = p.day ?? day, tm = 'time' in p ? p.time : e.time;
  app.ui.toast(`„${firstLine(e.title, 24)}“: ${dayWords(d, app.today())}${tm ? ' um ' + tm : ''}${p.mins ? ', ' + durationWords(p.mins) : ''}`, { label: 'Rückgängig', run: () => app.undo() });
}
