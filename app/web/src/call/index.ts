/* Anrufe „Am Tisch“ für die App: anrufen, angerufen werden, Gäste einladen, am Ende mitnehmen. */
import './call.css';
import type { CallDeps } from '../core/ports.js';
import { newId, type Contact, type Id, type List, type Note } from '../core/model.js';
import { WsRelay, cleanName, decodeSecret, guestOf, newTable, random, restoreIdentity, roomKeys, toUrl, type SavedRoom, type TablePaper } from '../../../client/src/call.js';
import type { OrdoClient } from '../../../client/src/client.js';
import { button, h, names, sheet } from './dom.js';
import { Tisch, choice, knotSvg, type Laid, type Result } from './tisch.js';

export interface CallEvent { type: string; space?: string; from?: string; ct?: string }
export interface CallController { start(contact?: Id): Promise<void>; onEvent(ev: CallEvent): void; destroy(): void }
/** Zum Klingeln bei Kontakten braucht der Anruf den angemeldeten Client. Ohne ihn gehen nur Tische mit Gast-Link. */
export type CallClient = Pick<OrdoClient, 'userId' | 'sendSignal' | 'openSignal' | 'listSpaces' | 'members' | 'createTeamSpace' | 'invite' | 'invitations' | 'acceptInvite' | 'declineInvite'>;
export type MountDeps = CallDeps & { client?: CallClient | null };

export const SAVE = 'ordo-tisch';
const SPACE = 'ORDO Anruf'; // eigene kleine Fläche pro Paar, nur zum Klingeln: so hat niemand Drittes den Schlüssel
const RING = 6000, RING_FOR = 45_000;
interface Ring { id: string; name: string; pass: string; user?: string; space?: string; text: string; timer?: ReturnType<typeof setInterval>; until: number }
interface Incoming { room: string; secret: string; pass: string; name: string; from: string; space: string; el: HTMLElement; timer: ReturnType<typeof setTimeout> }
interface Signal { k?: unknown; s?: unknown; p?: unknown; n?: unknown; r?: unknown; j?: unknown }

export function mountCall(root: HTMLElement, deps: MountDeps): CallController {
  const { store, ui, gate } = deps, layer = h('div', { class: 'ordo-anruf' });
  let table: Tisch | null = null, busy = false, dead = false, incoming: Incoming | null = null;
  const rings = new Map<string, Ring>(), gone = new Set<string>(), title = document.title;
  root.append(layer);

  /* ---------- Tisch ---------- */
  function relay(keys: { room: string; proof: string }, me: { id: string; pub: string }, seat: string, host: boolean) {
    return new WsRelay({ base: base(), room: keys.room, proof: keys.proof, me: { id: me.id, pub: me.pub }, seat, ...(host ? { token: () => deps.server?.token() ?? '' } : {}) });
  }
  const base = () => deps.server?.base || location.origin;
  function sit(o: { secret: ReturnType<typeof decodeSecret> & object; keys: Awaited<ReturnType<typeof roomKeys>>; me: Awaited<ReturnType<typeof restoreIdentity>>; seat: string; host: boolean; pass?: string; saved?: SavedRoom }, video: boolean): Tisch {
    const t: Tisch = new Tisch({
      root: layer,
      room: { name: deps.me.name || 'Ohne Namen', secret: o.secret, keys: o.keys, me: o.me, seat: o.seat, host: o.host, pass: o.pass, relay: relay(o.keys, o.me, o.seat, o.host), acceptPass: arrived, ...(o.saved ? { people: o.saved.people, version: o.saved.version } : {}) },
      pick: { list: things, allow: (what, to) => gate({ title: 'Auf den Tisch legen', what, notIncluded: 'Alles andere auf deiner Fläche bleibt bei dir. Dein Original ändert sich nicht.', to: `${to}, auch wer später dazukommt` }) },
      ...(o.host ? { invite: () => invite(t) } : {}),
      onChange: () => { void t.room.save().then((s) => { if (table === t && t.room.phase !== 'ended') try { sessionStorage.setItem(SAVE, JSON.stringify(s)); } catch { /* dann geht Neuladen nicht */ } }); },
      onEnd: (r) => ended(t, r),
    });
    table = t; document.documentElement.dataset.anruf = '1'; void t.sit(true, video);
    return t;
  }
  async function openTable(): Promise<Tisch | null> {
    if (table) return table;
    if (busy) return null; busy = true;
    try { const n = await newTable(); if (dead) return null; return sit({ ...n, host: true }, true); } finally { busy = false; }
  }
  function ended(t: Tisch, r: Result): void {
    for (const id of [...rings.keys()]) stopRing(id, true);
    if (table === t) table = null;
    delete document.documentElement.dataset.anruf; try { sessionStorage.removeItem(SAVE); } catch { /* egal */ }
    const why = { left: '', denied: 'Du wurdest nicht hereingelassen.', removed: 'Du wurdest vom Tisch gebeten.', no_room: 'Diesen Tisch gibt es nicht mehr.', full: 'Am Tisch ist kein Platz mehr frei.', no_session: 'Der Tisch ließ sich nicht öffnen. Melde dich neu an und versuch es noch einmal.', replaced: 'Du sitzt jetzt in einem anderen Fenster am Tisch.', expired: 'Der Tisch wurde nach langer Zeit abgeräumt.', error: 'Der Anruf ist abgebrochen.' }[r.reason];
    if (why) ui.toast(why);
    if (!dead && r.reason !== 'replaced') takeAway(r);
  }

  /* ---------- Jemanden anrufen ---------- */
  async function start(contact?: Id): Promise<void> {
    if (!deps.server) { ui.toast('Anrufe gehen nur mit Konto. Bis dahin liegt alles nur auf diesem Gerät.', { label: 'Einstellungen', run: () => ui.show({ view: 'einstellungen' }) }); return; }
    const c = contact ? store.get(contact, 'contact') : undefined;
    const t = await openTable(); if (t && c) void call(t, c);
  }
  const mail = (s?: string) => (s ?? '').trim().toLowerCase();
  const contactOf = (email: string) => store.all('contact').find((c) => mail(c.email) === email);
  const show = (t: Tisch) => t.calling([...rings.values()].map((r) => ({ id: r.id, name: r.name, text: r.text })));

  async function call(t: Tisch, c: Contact): Promise<void> {
    const cl = deps.client, email = mail(c.email);
    const link: [string, () => void] = ['Link schicken', () => { t.unnote('ruf'); void shareLink(t); }];
    if (!cl) { t.note('ruf', `Für ${c.name} kannst du einen Gast-Link schicken.`, [link]); return; }
    if (!email) { t.note('ruf', `Bei ${c.name} steht keine E-Mail. Schick einen Link, damit geht es ohne Konto.`, [link, ['Schließen', () => t.unnote('ruf')]]); return; }
    if ([...rings.values()].some((r) => r.id === 'ruf-' + c.id)) return;
    const r: Ring = { id: 'ruf-' + c.id, name: c.name, pass: toUrl(random(16)), text: 'wird gerufen', until: Date.now() + RING_FOR };
    rings.set(r.id, r); show(t);
    const fail = (text: string, acts: [string, () => void][] = [link]) => { rings.delete(r.id); if (table === t) { show(t); t.note('ruf', text, [...acts, ['Schließen', () => t.unnote('ruf')]]); } };
    try {
      let where = await find(cl, email);
      if (!where) {
        if (!(await gate({ title: `${c.name} zum ersten Mal anrufen`, what: 'Deine E-Mail-Adresse und dass du anrufen möchtest', notIncluded: 'Nichts von deiner Fläche, deinem Kalender oder deinen Kontakten', to: email }))) { rings.delete(r.id); show(t); return; }
        where = await meet(cl, email);
      }
      if (table !== t || !rings.has(r.id)) return;
      Object.assign(r, where);
      if (!where.known) { r.until = Date.now() + 120_000; r.text = 'muss dich einmal bestätigen'; show(t); }
      const ring = () => {
        if (Date.now() > r.until) { stopRing(r.id, true); if (table === t) { show(t); t.note('ruf', `${c.name} geht gerade nicht ran.`, [['Noch einmal', () => { t.unnote('ruf'); void call(t, c); }], link]); } return; }
        cl.sendSignal(r.space!, r.user!, { k: 'tisch', s: t.room.link, p: r.pass, n: deps.me.name }).catch(() => { r.text = 'keine Verbindung'; show(t); });
      };
      ring(); r.timer = setInterval(ring, RING);
    } catch (e) {
      const code = (e as { code?: string }).code;
      fail(code === 'not_found' ? `Zu ${email} gibt es kein ORDO-Konto. Mit einem Link geht es auch ohne.` : code === 'key_changed' ? `Bei ${c.name} hat sich der Sicherheitsschlüssel geändert. Frag erst persönlich nach, ob das stimmt.` : 'Das Klingeln hat nicht geklappt. Prüf deine Verbindung und versuch es noch einmal.', code === 'key_changed' ? [] : [link]);
    }
  }
  async function pairs(cl: CallClient) { return (await cl.listSpaces()).filter((s) => s.kind === 'team' && s.name === SPACE); }
  async function find(cl: CallClient, email: string): Promise<{ user: string; space: string; known: boolean } | null> {
    for (const s of await pairs(cl)) { const m = (await cl.members(s.id)).filter((x) => x.userId !== cl.userId); if (m.length === 1 && mail(m[0]!.email) === email) return { user: m[0]!.userId, space: s.id, known: m[0]!.status === 'active' }; }
    return null;
  }
  async function meet(cl: CallClient, email: string): Promise<{ user: string; space: string; known: boolean }> {
    let space = ''; // eine früher angelegte, leere Fläche weiterverwenden
    for (const s of await pairs(cl)) if (s.role === 'owner' && (await cl.members(s.id)).length === 1) { space = s.id; break; }
    space ||= (await cl.createTeamSpace(SPACE)).id;
    return { user: (await cl.invite(space, email, 'editor')).userId, space, known: false };
  }
  /** Der Einmal-Ausweis aus dem Klingeln wurde vorgezeigt: hereinlassen, ohne zu fragen */
  function arrived(pass: string): string | null {
    const r = [...rings.values()].find((x) => x.pass === pass); if (!r) return null;
    if (r.space && r.user && table) void deps.client?.sendSignal(r.space, r.user, { k: 'tisch-ende', r: table.room.roomId, j: true }).catch(() => {});
    clearInterval(r.timer); rings.delete(r.id); if (table) show(table);
    return r.name;
  }
  function stopRing(id: string, tell: boolean): void {
    const r = rings.get(id); if (!r) return; clearInterval(r.timer); rings.delete(id);
    if (tell && r.space && r.user && table) void deps.client?.sendSignal(r.space, r.user, { k: 'tisch-ende', r: table.room.roomId }).catch(() => {});
  }

  /* ---------- Einladen ---------- */
  function invite(t: Tisch): void {
    const people = store.all('contact').filter((c) => c.email && !rings.has('ruf-' + c.id) && !t.seatedNames.includes(c.name)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const rows = h('div', { class: 'auswahl' }), q = h('input', { type: 'search', placeholder: 'Kontakt suchen', 'aria-label': 'Kontakt suchen', on: { input: () => fill() } });
    const fill = () => { const s2 = q.value.trim().toLowerCase(), l = people.filter((c) => (c.name + ' ' + (c.firm ?? '')).toLowerCase().includes(s2)).slice(0, 50); rows.replaceChildren(...l.map((c) => choice(c.name, c.firm ?? c.email ?? '', () => { s.close(); void call(t, c); })), ...(l.length ? [] : [h('p', { class: 'klein' }, people.length ? 'Niemand gefunden.' : 'Kontakte mit E-Mail erscheinen hier.')])); };
    const s = sheet(t.el, 'An den Tisch holen', [h('div', { class: 'wahl' }, choice('Link für Gäste', 'Geht ohne Konto. Du lässt jede Person einzeln herein.', () => { s.close(); void shareLink(t); })), ...(deps.client ? [h('h3', {}, 'Anrufen'), ...(people.length > 6 ? [q] : []), rows] : [])], { cls: 'hoch' });
    fill();
  }
  async function shareLink(t: Tisch): Promise<void> {
    if (!(await gate({ title: 'Gast-Link weitergeben', what: 'Ein Link zu diesem Tisch', notIncluded: 'Nichts von deiner Fläche. Wer den Link hat, wartet, bis du hereinlässt.', to: 'wem du ihn schickst' })) || table !== t) return;
    const url = `${base().replace(/\/$/, '')}/gast#${t.room.link}`, state = h('p', { class: 'klein', role: 'status' });
    const field = h('input', { type: 'text', readOnly: true, 'aria-label': 'Gast-Link', value: url, on: { focus: () => field.select() } });
    const copy = async () => { try { await navigator.clipboard.writeText(url); state.textContent = 'Kopiert. Schick ihn nur den Personen, die kommen sollen.'; } catch { field.focus(); field.select(); state.textContent = 'Markiert. Kopiere ihn mit Strg+C.'; } };
    const share = (navigator as Navigator & { share?: (d: { url: string }) => Promise<void> }).share && matchMedia('(pointer: coarse)').matches ? button('Verschicken', () => void navigator.share({ url }).catch(() => {}), 'knopf papier') : null;
    sheet(t.el, 'Link für Gäste', [field, h('footer', { class: 'links' }, button('Link kopieren', () => void copy(), 'knopf dunkel'), share), state, h('p', { class: 'klein' }, 'Der Link gilt nur für diesen Tisch. Der Schlüssel steckt hinter dem # und kommt nie beim Server an.')], { cls: 'schmal' });
  }
  /** Notizen und Listen der Fläche, als Kopie */
  function things(): { label: string; art: string; take: () => Laid }[] {
    const paper = (p: string) => p as TablePaper;
    return [...store.all('note').filter((n) => n.text.trim()).sort((a, b) => b.created - a.created).map((n) => ({ label: n.text.trim(), art: 'Notiz', take: (): Laid => ({ art: 'notiz', paper: paper(n.paper), text: n.text, items: [] }) })),
      ...store.all('list').sort((a, b) => b.created - a.created).map((l) => ({ label: l.title || 'Liste', art: 'Liste', take: (): Laid => ({ art: 'liste', paper: 'weiss', text: l.title, items: store.all('task').filter((x) => x.list === l.id).sort((a, b) => a.order - b.order).map((x) => ({ t: x.text, done: x.done })) }) }))];
  }

  /* ---------- Angerufen werden: jemand zieht am Faden ---------- */
  function rope(cls: string, kids: (Node | null)[]): HTMLElement {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    svg.setAttribute('class', 'zug-faden'); svg.setAttribute('viewBox', '0 0 40 120'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', 'M20 0C20 30 14 44 20 62S26 82 20 92C13 98 10 86 18 86S30 96 20 100L20 120'); svg.append(p);
    return h('div', { class: 'zug ' + cls, role: 'alertdialog', 'aria-label': 'Eingehender Anruf' }, h('div', { class: 'zug-inhalt' }, svg, h('div', { class: 'zug-zettel' }, ...kids.filter((x): x is Node => !!x))));
  }
  const tug = (el: HTMLElement) => { const x = el.firstElementChild as HTMLElement; x.classList.remove('zieht'); void x.offsetWidth; x.classList.add('zieht'); };
  async function onEvent(ev: CallEvent): Promise<void> {
    const cl = deps.client; if (!cl || dead) return;
    if (ev.type === 'spaces' || ev.type === 'hello') { void asked(cl); return; }
    if (ev.type !== 'signal' || !ev.space || !ev.from || !ev.ct) return;
    let d: Signal; try { d = await cl.openSignal({ space: ev.space, from: ev.from, ct: ev.ct }) as Signal; } catch { return; }
    if (!d || typeof d !== 'object' || dead) return;
    if (d.k === 'tisch' && typeof d.s === 'string' && typeof d.p === 'string') await ringing(cl, ev.space, ev.from, d.s, d.p.slice(0, 40), cleanName(d.n));
    else if (d.k === 'tisch-ende' && typeof d.r === 'string') { gone.add(d.r); if (incoming?.room === d.r) { const n = incoming.name; hush(); if (!d.j && !table) ui.toast(n + ' hat angerufen.'); } }
    else if (d.k === 'tisch-nein' && table) { const r = [...rings.values()].find((x) => x.user === ev.from && x.space === ev.space); if (r) { clearInterval(r.timer); rings.delete(r.id); show(table); table.note('ruf', `${r.name} kann gerade nicht.`, [], 7000); } }
  }
  async function ringing(cl: CallClient, space: string, from: string, secret: string, pass: string, said: string): Promise<void> {
    const sec = decodeSecret(secret); if (!sec) return;
    const { room } = await roomKeys(sec.key);
    if (gone.has(room) || dead) return;
    if (incoming?.room === room) { tug(incoming.el); clearTimeout(incoming.timer); incoming.timer = setTimeout(missed, RING * 2.5); return; }
    if (incoming) return;
    if (table?.room.roomId === room) return;
    let who = said || 'Jemand', sub = '';
    try { const m = (await cl.members(space)).find((x) => x.userId === from); if (m) { const c = contactOf(mail(m.email)); who = c?.name ?? (said || m.email); sub = c ? '' : m.email; } } catch { /* Name aus dem Klingeln genügt */ }
    if (incoming || gone.has(room) || dead) return;
    const go = async (video: boolean) => {
      const prev = table; gone.add(room); hush(); if (prev) prev.leave();
      const g = await guestOf(sec); if (!dead) sit({ ...g, host: false, pass }, video);
    };
    const el = rope('', [h('p', {}, h('b', {}, who), ' ruft dich an den Tisch.', sub ? h('small', {}, sub) : null), table ? h('p', { class: 'klein' }, 'Wenn du hingehst, verlässt du deinen jetzigen Tisch.') : null,
      h('div', { class: 'zug-knoepfe' }, button('Dazusetzen', () => void go(true), 'knopf dunkel'), button('Ohne Kamera', () => void go(false), 'knopf papier'), button('Nicht jetzt', () => { gone.add(room); hush(); void cl.sendSignal(space, from, { k: 'tisch-nein', r: room }).catch(() => {}); }, 'knopf leise'))]);
    incoming = { room, secret, pass, name: who, from, space, el, timer: setTimeout(missed, RING * 2.5) };
    layer.append(el); tug(el); document.title = who + ' ruft an';
  }
  function hush(): void { if (!incoming) return; clearTimeout(incoming.timer); incoming.el.remove(); incoming = null; document.title = title; }
  function missed(): void { const n = incoming?.name; hush(); if (n) ui.toast(n + ' hat angerufen.'); }
  /** Erster Anruf überhaupt: einmal erlauben, danach klingelt es direkt */
  const offers = new Map<string, HTMLElement>();
  async function asked(cl: CallClient): Promise<void> {
    let l: Awaited<ReturnType<CallClient['invitations']>>; try { l = (await cl.invitations()).filter((i) => i.name === SPACE); } catch { return; }
    if (dead) return;
    for (const [id, el] of offers) if (!l.some((i) => i.spaceId === id)) { el.remove(); offers.delete(id); }
    for (const i of l.slice(0, 3)) {
      if (offers.has(i.spaceId)) continue;
      const who = contactOf(mail(i.from))?.name, changed = i.trust === 'changed';
      const end = () => { offers.get(i.spaceId)?.remove(); offers.delete(i.spaceId); };
      const el = rope('frage', [h('p', {}, h('b', {}, who ?? i.from), ' möchte dich über ORDO anrufen.', who ? h('small', {}, i.from) : null), h('p', { class: 'klein' }, changed ? 'Vorsicht: Der Sicherheitsschlüssel dieser Person hat sich geändert. Frag erst persönlich nach.' : 'Das fragt ORDO nur beim ersten Mal.'),
        h('div', { class: 'zug-knoepfe' }, changed ? null : button('Erlauben', () => { end(); cl.acceptInvite(i.spaceId).catch(() => ui.toast('Das hat nicht geklappt. Versuch es noch einmal.')); }, 'knopf dunkel'), button('Nein', () => { end(); void cl.declineInvite(i.spaceId).catch(() => {}); }, 'knopf leise'))]);
      offers.set(i.spaceId, el); layer.append(el); tug(el);
    }
  }

  /* ---------- Mitnehmen: Knoten werden nach Bestätigung zu Notiz und Aufgaben ---------- */
  function takeAway(r: Result): void {
    const cards = r.cards.filter((c) => !r.mine.has(c.id) ? c.text.trim() || c.items.length : (c.text.trim() || c.items.length) && !same(c));
    if (!r.knots.length && !cards.length) return;
    const who = r.people.length ? names(r.people) : 'mir selbst', day = new Date(r.started), heading = `Gespräch mit ${who} am ${day.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    const picks: { box: HTMLInputElement; k?: Result['knots'][number]; c?: Result['cards'][number] }[] = [];
    const row = (p: { k?: Result['knots'][number]; c?: Result['cards'][number] }, label: string, sub: string, icon: Node | null) => { const box = h('input', { type: 'checkbox', checked: true }); picks.push({ box, ...p }); return h('label', { class: 'mit' }, box, icon, h('span', {}, h('b', {}, label), h('small', {}, sub))); };
    const K = { entscheidung: 'Entscheidung', aufgabe: 'Aufgabe', frage: 'Offene Frage' };
    const list = h('div', { class: 'mitnehmen' }, ...r.knots.map((k) => row({ k }, k.t || K[k.art], `${K[k.art]}, geknüpft von ${k.name}`, knotSvg(k.art))), ...cards.map((c) => row({ c }, c.text.split('\n')[0]!.slice(0, 80) || (c.art === 'liste' ? 'Liste' : 'Zettel'), 'Zettel vom Tisch, als Kopie', null)));
    const s = sheet(layer, 'Das nimmst du mit', [h('p', { class: 'klein' }, heading), list, h('footer', {}, button('Nichts mitnehmen', () => s.close(), 'knopf leise'), button('Auf die Fläche legen', () => { s.close(); keep(heading, picks.filter((p) => p.box.checked)); }, 'knopf dunkel'))], { cls: 'schmal', close: 'Schließen' });
  }
  /** Unverändert zurück: das Original liegt ja schon auf der Fläche */
  const same = (c: Result['cards'][number]) => c.art === 'notiz' ? store.all('note').some((n) => n.text === c.text) : store.all('list').some((l) => l.title === c.text && JSON.stringify(store.all('task').filter((t) => t.list === l.id).sort((a, b) => a.order - b.order).map((t) => [t.text, t.done])) === JSON.stringify(c.items.map((i) => [i.t, i.done])));
  function keep(heading: string, picks: { k?: Result['knots'][number]; c?: Result['cards'][number] }[]): void {
    if (!picks.length) return;
    const knots = picks.flatMap((p) => p.k ?? []), cards = picks.flatMap((p) => p.c ?? []), of = (a: string) => knots.filter((k) => k.art === a).map((k) => k.t || (a === 'frage' ? 'Frage ohne Text' : 'Entscheidung ohne Text') + ', ' + new Date(k.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
    const dec = of('entscheidung'), open = of('frage'), tasks = knots.filter((k) => k.art === 'aufgabe'), now = Date.now(), first = newId();
    const text = [heading, ...(dec.length ? ['', 'Entschieden', ...dec.map((x) => '– ' + x)] : []), ...(open.length ? ['', 'Noch offen', ...open.map((x) => '– ' + x)] : []), ...(tasks.length ? ['', tasks.length === 1 ? 'Eine Aufgabe liegt daneben.' : `${tasks.length} Aufgaben liegen daneben.`] : [])].join('\n');
    const all = [...store.all('note'), ...store.all('list')], right = all.length ? Math.max(...all.map((e) => e.x + e.w)) + 48 : 80, top = all.length ? Math.min(...all.map((e) => e.y)) : 80;
    let z = all.reduce((m, e) => Math.max(m, e.z), 0), x = right;
    store.change('Gespräch mitnehmen', (tx) => {
      const list = (title: string, items: { t: string; done: boolean }[]) => { const l: List = { id: newId(), k: 'list', created: now, x, y: top, w: 260, title, z: ++z }; tx.put(l); items.forEach((i, n) => tx.put({ id: newId(), k: 'task', created: now, list: l.id, text: i.t, done: i.done, ...(i.done ? { doneAt: now } : {}), order: n })); x += 260 + 32; };
      const note = (id: Id, t: string, paper: Note['paper'], w: number) => { const lines = t.split('\n').reduce((n, l) => n + 1 + Math.floor(l.length / 34), 0); tx.put({ id, k: 'note', created: now, x, y: top, w, h: Math.min(560, Math.max(160, 48 + lines * 24)), text: t, paper, z: ++z }); x += w + 32; };
      if (knots.length) note(first, text, 'weiss', 300);
      if (tasks.length) list('Aufgaben: ' + heading, tasks.map((k) => ({ t: k.t || 'Aufgabe ohne Text', done: false })));
      for (const c of cards) if (c.art === 'liste') list(c.text || 'Liste', c.items); else note(knots.length || c !== cards[0] ? newId() : first, c.text, c.paper, 260);
    });
    const goTo = store.get(first, 'note') ? first : undefined;
    ui.toast('Liegt auf deiner Fläche.', goTo ? { label: 'Zeigen', run: () => { ui.show({ view: 'flaeche' }); ui.focus(goTo); } } : undefined);
  }

  /* ---------- Neu geladen? Zurück an den Tisch ---------- */
  let back: HTMLElement | null = null;
  try {
    const raw = sessionStorage.getItem(SAVE), s = raw ? JSON.parse(raw) as SavedRoom : null, sec = s && s.v === 1 && Date.now() - s.at < 12 * 3600_000 ? decodeSecret(s.secret) : null;
    if (s && sec && deps.server) {
      const forget = () => { back?.remove(); back = null; };
      back = rope('zurueck', [h('p', {}, h('b', {}, 'Du warst gerade noch am Tisch.')), h('div', { class: 'zug-knoepfe' },
        button('Wieder hinsetzen', () => { forget(); void (async () => { if (table) return; sit({ secret: sec, keys: await roomKeys(sec.key), me: await restoreIdentity(s.jwk), seat: s.seat, host: s.host, saved: s }, true); })(); }, 'knopf dunkel'),
        button('Lassen', () => { forget(); try { sessionStorage.removeItem(SAVE); } catch { /* egal */ } }, 'knopf leise'))]);
      layer.append(back);
    } else if (raw) sessionStorage.removeItem(SAVE);
  } catch { /* kein Speicher im Fenster: kein Zurück nach Neuladen */ }
  if (deps.client) void asked(deps.client);

  return {
    start: (c) => { back?.remove(); back = null; return start(c); },
    onEvent: (ev) => { void onEvent(ev); },
    destroy: () => { if (dead) return; dead = true; hush(); table?.leave(); layer.remove(); delete document.documentElement.dataset.anruf; },
  };
}
