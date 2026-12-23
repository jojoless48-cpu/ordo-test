/* ORDO Meet: ohne Konto an den Tisch, als Gast mit Link oder mit einem neuen eigenen Tisch. Der Schlüssel hinter dem # verschwindet als Allererstes aus der Adresszeile. */
const fromHash = location.hash.slice(1); if (location.hash) history.replaceState(null, '', location.pathname);

import '../design/tokens.css';
import './call.css';
import { cleanName, decodeSecret, guestOf, newTable, restoreIdentity, roomKeys, type RoomSecret, type SavedRoom } from '../../../client/src/call.js';
import { button, h, names, setText } from './dom.js';
import { freieTische, tischRelay } from '../core/ort.js';
import { linkSheet } from './einladen.js';
import { Devices, deviceRows } from './geraete.js';
import { Sound } from './klang.js';
import { eintritt, runde, zeichen } from './zeichen.js';
import { Tisch, knotSvg, show, type Result } from './tisch.js';

const SAVE = 'ordo-gast', NAME = 'ordo-gast-name';
const read = (s: Storage, k: string): string | null => { try { return s.getItem(k); } catch { return null; } };
const write = (s: Storage, k: string, v: string | null): void => { try { if (v === null) s.removeItem(k); else s.setItem(k, v); } catch { /* geht auch ohne */ } };
const root = document.getElementById('gast')!;
const dark = matchMedia('(prefers-color-scheme: dark)'), tint = () => { if (dark.matches) document.documentElement.dataset.dark = '1'; else delete document.documentElement.dataset.dark; };
tint(); dark.addEventListener('change', tint);

interface Kept { secret: string; room?: SavedRoom }
type Seat = Awaited<ReturnType<typeof newTable>>;
let kept: Kept | null = null;
try { kept = JSON.parse(read(sessionStorage, SAVE) ?? 'null') as Kept | null; } catch { /* neu anfangen */ }
if (fromHash && kept?.secret !== fromHash) kept = { secret: fromHash };
if (kept?.room && Date.now() - kept.room.at > 12 * 3600_000) kept = { secret: kept.secret };
const secret: RoomSecret | null = kept ? decodeSecret(kept.secret) : null;
const keep = () => write(sessionStorage, SAVE, kept ? JSON.stringify(kept) : null);

function page(cls: string, ...kids: (Node | string | null)[]): void { root.replaceChildren(h('main', { class: 'vorraum ' + cls }, ...kids)); scrollTo(0, 0); }
const sicher = () => h('p', { class: 'klein fuss' }, 'Ton, Bild und Zettel gehen verschlüsselt von Gerät zu Gerät. Nichts wird aufgenommen.');

if (secret) { keep(); lobby(secret); }
else if (fromHash) page('schmal', h('h1', {}, 'Dieser Link ist unvollständig'), h('p', {}, 'Bitte lass ihn dir noch einmal schicken und öffne ihn ganz.'), button('Zu ORDO Meet', start, 'knopf papier'));
else start();

/** Ohne Link: eigenen Tisch aufmachen oder einen Link einsetzen */
function start(): void {
  kept = null; keep();
  const err = h('p', { class: 'fehler', role: 'alert' }), link = h('input', { type: 'text', inputMode: 'url', placeholder: 'Link einsetzen', 'aria-label': 'Link zu einem Tisch', autocomplete: 'off', spellcheck: false });
  const join = h('form', { class: 'mit-link', novalidate: true, on: { submit: (e: Event) => { e.preventDefault(); const t = link.value.trim(), sec = decodeSecret(t.includes('#') ? t.slice(t.indexOf('#') + 1) : t); if (!sec) { setText(err, 'Das ist kein vollständiger Link zu einem Tisch.'); link.focus(); return; } kept = { secret: t.slice(t.indexOf('#') + 1) }; keep(); lobby(sec); } } }, link, h('button', { type: 'submit', class: 'knopf papier' }, 'Hingehen'));
  const open = button('Neuen Tisch aufmachen', () => { open.disabled = true; void newTable().then((n) => lobby(n.secret, n)).catch(() => { open.disabled = false; setText(err, 'Das hat nicht geklappt. ORDO Meet braucht eine sichere Verbindung (https).'); }); }, 'knopf dunkel gross');
  page('empfang', h('div', { class: 'worte' }, h('h1', {}, 'ORDO Meet'), h('p', { class: 'einleitung' }, freieTische ? 'Setzt euch an einen Tisch, auch wenn ihr weit auseinander seid. Mach einen auf und schick den Link herum. Niemand braucht ein Konto.' : 'Mit einem Link setzt du dich ohne Konto dazu. Einen neuen Tisch machst du in ORDO auf.'),
    freieTische ? open : null, h('div', { class: 'dazu' }, h('p', {}, 'Du hast schon einen Link?'), join, err)), h('div', { class: 'schaubild', 'aria-hidden': 'true' }, runde()),
    h('p', { class: 'klein fuss' }, 'Bis sechs Personen. Ton, Bild und Zettel gehen verschlüsselt von Gerät zu Gerät. Nichts wird aufgenommen.'));
}

function lobby(sec: RoomSecret, fresh?: Seat): void {
  const dev = new Devices(), back = !!kept?.room, host = !!fresh || !!kept?.room?.host;
  const video = h('video', { muted: true, autoplay: true, playsInline: true, 'aria-hidden': 'true' }); video.setAttribute('playsinline', '');
  const initial = h('span', { class: 'initial', 'aria-hidden': 'true' }), shape = h('div', { class: 'person ich vorschau', 'data-form': '1' }, h('span', { class: 'bild' }, initial, video)), level = h('i', {}), ton = new Sound();
  const name = h('input', { type: 'text', maxLength: 40, autocomplete: 'given-name', placeholder: 'Wie heißt du?', 'aria-label': 'Dein Name', value: kept?.room?.name ?? read(localStorage, NAME) ?? '' });
  const hint = h('p', { class: 'klein', role: 'status' }), err = h('p', { class: 'fehler', role: 'alert' });
  const taste = (id: string, run: () => void, extra: Node | null = null) => h('button', { type: 'button', class: 'werkzeug', 'data-t': id, on: { click: run } }, zeichen(id), h('b', {}), extra);
  const mic = taste('mikro', () => { wantMic = !wantMic; if (wantMic && !dev.mic) void dev.take(true, false).then(paint); paint(); }, h('span', { class: 'pegel', 'aria-hidden': 'true' }, level)), cam = taste('kamera', () => { wantCam = !wantCam; if (wantCam) void dev.take(false, true).then(paint); else dev.drop('cam'); paint(); });
  const rows = h('div', { class: 'wahl-geraete', hidden: true }), pick = h('button', { type: 'button', class: 'werkzeug', 'data-t': 'geraete', 'aria-expanded': 'false', on: { click: () => { rows.hidden = !rows.hidden; pick.setAttribute('aria-expanded', String(!rows.hidden)); if (!rows.hidden) void deviceRows(dev, (id) => void ton.output(id), paint).then((l) => rows.replaceChildren(...l)); } } }, zeichen('geraete'), h('b', {}, 'Geräte'));
  dev.onMic = (t) => ton.setOwn(t);
  const uhr = setInterval(() => { level.style.transform = `scaleX(${wantMic ? Math.min(1, ton.ownLevel() * 1.3).toFixed(2) : 0})`; }, 90), still = () => { clearInterval(uhr); ton.close(); };
  let wantMic = true, wantCam = true, asking = true;
  const paint = () => {
    const camOn = wantCam && !!dev.cam, micOn = wantMic && !!dev.mic;
    show(video, camOn ? dev.cam : null); shape.classList.toggle('mit-bild', camOn); setText(initial, [...cleanName(name.value)][0]?.toUpperCase() ?? '');
    setText(mic.querySelector('b')!, micOn ? 'Mikro an' : 'Mikro aus'); mic.setAttribute('aria-pressed', String(micOn)); setText(cam.querySelector('b')!, camOn ? 'Kamera an' : 'Kamera aus'); cam.setAttribute('aria-pressed', String(camOn));
    const m = wantMic && !dev.mic, c = wantCam && !dev.cam;
    setText(hint, asking ? 'Dein Browser fragt gleich nach Kamera und Mikrofon. Erlaube beides, dann siehst du dich hier.' : m && c ? 'Ohne Mikro und Kamera kannst du zuhören und mitschreiben.' : m ? 'Ohne Mikro kannst du zuhören und mitschreiben.' : c ? 'Ohne Kamera sitzt du mit deinem Namen am Tisch.' : 'Nur du siehst dieses Bild. Sprich kurz, dann bewegt sich der Balken unter dem Mikro.');
  };
  name.addEventListener('input', () => { setText(err, ''); paint(); });
  const go = async () => {
    const n = cleanName(name.value); if (!n) { setText(err, 'Sag kurz, wie du heißt. So weiß man am Tisch, wer an der Tür steht.'); name.focus(); return; }
    write(localStorage, NAME, n); enter.disabled = true;
    const keys = await roomKeys(sec.key), old = kept?.room, g = old ? { me: await restoreIdentity(old.jwk), seat: old.seat } : fresh ?? await guestOf(sec);
    still(); root.replaceChildren(); const layer = h('div', { class: 'ordo-anruf' }); root.append(layer);
    if (!wantMic) dev.drop('mic'); dev.onMic = dev.onCam = () => {};
    const t: Tisch = new Tisch({
      root: layer, devices: dev,
      room: { name: n, secret: sec, keys, me: g.me, seat: g.seat, host, relay: tischRelay({ base: location.origin, room: keys.room, proof: keys.proof, me: { id: g.me.id, pub: g.me.pub }, seat: g.seat, ...(host ? { token: () => '' } : {}) }), ...(old ? { people: old.people, version: old.version } : {}) },
      ...(host ? { invite: () => linkSheet(t, location.origin) } : {}),
      onChange: () => { void t.room.save().then((s) => { if (t.room.phase !== 'ended') { kept = { secret: t.room.link, room: s }; keep(); } }); },
      onEnd: (r) => { kept = host ? null : { secret: t.room.link }; if (r.reason === 'left' && !host) keep(); else write(sessionStorage, SAVE, null); after(sec, r, host); },
    });
    void t.sit(wantMic, wantCam);
  };
  const enter = h('button', { type: 'submit', class: 'knopf dunkel gross' }, back ? 'Wieder hinsetzen' : host ? 'Hinsetzen' : 'Anklopfen');
  const form = h('form', { class: 'tafel', novalidate: true, on: { submit: (e: Event) => { e.preventDefault(); void go(); } } },
    h('label', { class: 'platzkarte' }, h('span', {}, 'Dein Name'), name), err, h('div', { class: 'reihe-knoepfe' }, mic, cam, pick), hint, rows, enter, host || back ? null : h('p', { class: 'klein' }, 'Du klopfst erst an. Am Tisch lässt dich jemand herein.'));
  page('eintritt', h('h1', {}, back ? 'Dein Platz ist noch frei' : host ? 'Dein neuer Tisch' : 'Dein Platz am Tisch'), h('div', { class: 'buehne' }, eintritt(), shape), form, sicher());
  paint(); void dev.take(true, true).then(() => { asking = false; paint(); });
}

function after(sec: RoomSecret, r: Result, host: boolean): void {
  const t = { left: 'Du bist gegangen', denied: 'Heute leider nicht', removed: 'Du wurdest vom Tisch gebeten', no_room: 'Diesen Tisch gibt es nicht mehr', full: 'Am Tisch ist kein Platz mehr frei', no_session: 'Der Tisch ist gerade nicht erreichbar', replaced: 'Du sitzt schon in einem anderen Fenster', expired: 'Der Tisch wurde abgeräumt', error: 'Der Anruf ist abgebrochen' }[r.reason];
  const K = { entscheidung: 'Entscheidung', aufgabe: 'Aufgabe', frage: 'Offene Frage' }, state = h('p', { class: 'klein', role: 'status' });
  const cards = r.cards.filter((c) => c.text.trim() || c.items.length);
  const text = [`Gespräch mit ${names(r.people) || 'niemandem'} am ${new Date(r.started).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}`, ...r.knots.map((k) => `${K[k.art]}: ${k.t || 'ohne Text'}`), ...cards.map((c) => '\n' + [c.text, ...c.items.map((i) => (i.done ? '[x] ' : '[ ] ') + i.t)].join('\n'))].join('\n');
  page('schmal ende', h('h1', {}, t), r.reason === 'denied' ? h('p', {}, 'Man hat dich nicht hereingelassen. Vielleicht passt es ein anderes Mal.') : null,
    r.knots.length || cards.length ? h('div', { class: 'mitnehmen' }, h('h2', {}, 'Das ist vom Gespräch geblieben'), r.knots.length ? h('div', { class: 'am-schnuerchen' }, ...r.knots.map((k) => h('div', { class: 'mit' }, knotSvg(k.art), h('span', {}, h('b', {}, k.t || K[k.art]), h('small', {}, K[k.art] + ', ' + k.name))))) : null, ...cards.map((c) => h('div', { class: 'mit' }, h('span', {}, h('b', {}, c.text.split('\n')[0]!.slice(0, 80) || 'Zettel'), h('small', {}, 'Zettel vom Tisch')))),
      button('Alles kopieren', () => { navigator.clipboard.writeText(text).then(() => setText(state, 'Kopiert.'), () => setText(state, 'Kopieren geht hier nicht.')); }, 'knopf papier'), state) : null,
    host || r.reason !== 'left' ? button('Zu ORDO Meet', start, 'knopf dunkel') : button('Noch einmal anklopfen', () => lobby(sec), 'knopf dunkel'),
    h('p', { class: 'klein fuss' }, 'Du kannst dieses Fenster schließen. Auf diesem Gerät merkt sich ORDO nur deinen Namen.'));
}
