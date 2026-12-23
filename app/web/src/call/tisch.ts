/* Der Tisch: wer sitzt wo, was liegt darauf, wer hört wen. Baut die Oberfläche und verbindet sie mit Raum, Geräten und Klang.
   Dieselbe Klasse dient der App und der Gast-Seite; Unterschiede stecken nur in TischOptions. */
import { LIMITS, PAPERS, Room, TableState, shortId, type EndReason, type Entry, type KnotKind, type Knot, type LinkState, type Presence, type RoomOptions, type TableCard, type TablePaper } from '../../../client/src/call.js';
import { button, clamp, h, names, setText, sheet } from './dom.js';
import { AM_TISCH, amTisch, flur, freieStellen, kachel, naechste, ordne, spulenOrt, stelle, stossen, umfang, vorne, type Feld, type P2, type Plan, type Sitz } from './anordnung.js';
import { Thread } from './faden.js';
import { spule, tuer, zeichen } from './zeichen.js';
import { Devices, deviceRows, picked, type Trouble } from './geraete.js';
import { Sound, chime, loudness, side } from './klang.js';

export interface Laid { art: 'notiz' | 'liste'; paper: TablePaper; text: string; items: { t: string; done: boolean }[] }
export interface Result { reason: EndReason; knots: (Knot & { id: string })[]; cards: TableCard[]; mine: Set<string>; people: string[]; started: number }
export interface TischOptions {
  root: HTMLElement;
  room: Omit<RoomOptions, 'events'>;
  /** Auswahl von der eigenen Fläche; fehlt bei Gästen. Kümmert sich selbst um die Schleuse. */
  pick?: { list: () => { label: string; art: string; take: () => Laid }[]; allow: (what: string, to: string) => Promise<boolean> };
  invite?: () => void;
  /** Vom Vorraum mitgebrachte Geräte: nicht noch einmal fragen */
  devices?: Devices;
  onChange?: () => void;
  onEnd: (r: Result) => void;
}
interface Person { id: string; name: string; me: boolean; call?: string; el: HTMLElement; video: HTMLVideoElement; label: HTMLElement; state: HTMLElement; turn: HTMLElement; x: number; y: number; size: number; talkUntil: number; link: LinkState; whispersMe: boolean }
interface Paper { el: HTMLElement; body: HTMLElement; x: number; y: number; w: number; h: number }

const KIND: Record<KnotKind, string> = { entscheidung: 'Entscheidung', aufgabe: 'Aufgabe', frage: 'Frage' };
/* Knoten sind Schnur, keine Symbole aus einem Baukasten: fester Knoten, Schlaufe zum Aufziehen, offene Schlinge */
const KNOT: Record<KnotKind, string> = {
  entscheidung: 'M3 14C8 14 9 7 14 7S20 13 15 15 8 20 13 21 21 14 25 14',
  aufgabe: 'M3 15C9 15 12 13 14 14S9 3 6 7 11 13 14 14 17 3 22 6 18 14 14 14 20 15 25 15',
  frage: 'M3 20C9 20 14 20 17 15S19 4 13 5 8 13 13 17 21 20 25 20',
};
const TROUBLE: Record<Exclude<Trouble, null>, string> = { verweigert: 'ist nicht freigegeben', fehlt: 'wurde nicht gefunden', belegt: 'lässt sich gerade nicht öffnen' };
const SLOTS: P2[] = [{ x: -0.38, y: -0.1 }, { x: 0.38, y: 0.1 }, { x: 0, y: -0.05 }, { x: -0.8, y: 0.5 }, { x: 0.8, y: -0.5 }, { x: -0.8, y: -0.7 }, { x: 0.8, y: 0.7 }, { x: 0, y: -0.9 }, { x: 0, y: 0.9 }];
const HOLD = 260;

export class Tisch {
  readonly el: HTMLElement;
  readonly room: Room;
  readonly state: TableState;
  private dev: Devices;
  private sound = new Sound();
  private thread = new Thread();
  private field: HTMLElement; private plate: HTMLElement; private cardsEl: HTMLElement; private peopleEl: HTMLElement; private knotsEl: HTMLElement;
  private slips: HTMLElement; private bar: HTMLElement; private center: HTMLElement; private live: HTMLElement; private sub: HTMLElement; private inviteBtn: HTMLButtonElement | null = null;
  private people = new Map<string, Person>(); private order: string[] = [];
  private papers = new Map<string, Paper>(); private knots = new Map<string, HTMLButtonElement>();
  private away = new Map<string, number>(); private met = new Map<string, string>();
  private calls: { id: string; name: string; text: string }[] = [];
  private video = new Map<string, MediaStreamTrack>(); private screens = new Map<string, MediaStreamTrack>();
  private codes = new Map<string, string>();
  private mic = true; private cam = true; private up = false; private hand = 0; private writes = '';
  private whisper: string | null = null; private holding = false; private near: string | null = null; private ownTalk = 0;
  private plan: Plan | null = null; private vorn: string[] = []; private zuletzt = new Map<string, number>(); private redner = '';
  private rolle: HTMLButtonElement; private mehr: HTMLButtonElement; private tuerEl: HTMLElement;
  private count = 0; private drawing = false; private dead = false; private dragging = '';
  private ro: ResizeObserver; private poll: ReturnType<typeof setInterval>; private notes = new Map<string, HTMLElement>();
  private mine = new Set<string>(); private started = Date.now(); private wake: { release(): Promise<void> } | null = null;
  private open_: { id: string; refresh: () => void; close: () => void } | null = null;
  private menu: (() => void) | null = null; private blocked = false; private hint = !remembered('ordo-tisch-tipp');

  constructor(private o: TischOptions) {
    this.state = new TableState(o.room.me.id); this.dev = o.devices ?? new Devices();
    this.plate = h('div', { class: 'platte' }); this.cardsEl = h('div', { class: 'lage zettel-lage' }); this.peopleEl = h('div', { class: 'lage leute', role: 'group', 'aria-label': 'Am Tisch' });
    this.knotsEl = h('div', { class: 'lage knoten-lage', role: 'group', 'aria-label': 'Knoten im Gesprächsfaden' });
    this.center = h('div', { class: 'mitte' }); this.slips = h('div', { class: 'meldungen' }); this.live = h('div', { class: 'nur-hoeren', role: 'status', 'aria-live': 'polite' });
    this.rolle = h('button', { type: 'button', class: 'rolle', 'aria-label': 'Gesprächsfaden: alle Knoten zeigen', title: 'Alle Knoten', on: { click: () => this.threadSheet() } }, spule());
    this.mehr = h('button', { type: 'button', class: 'mehr', hidden: true, on: { click: () => this.cardSheet() } }); this.cardsEl.append(this.mehr); this.tuerEl = h('div', { class: 'tuer-ort', 'aria-hidden': 'true' }, tuer());
    this.field = h('div', { class: 'feld' }, this.plate, this.tuerEl, this.thread.svg, this.center, this.rolle, this.knotsEl, this.cardsEl, this.peopleEl);
    this.bar = h('div', { class: 'leiste', role: 'toolbar', 'aria-label': 'Am Tisch' });
    this.sub = h('p', { class: 'wer' });
    if (o.invite) this.inviteBtn = button('Einladen', () => o.invite!(), 'knopf papier');
    this.el = h('section', { class: 'tisch', 'aria-label': 'Anruf am Tisch' },
      h('header', { class: 'kopf' }, h('div', { class: 'titel' }, h('h1', {}, 'Am Tisch'), this.sub), h('div', { class: 'kopf-knoepfe' }, h('button', { type: 'button', class: 'knopf leise geraete', title: 'Mikrofon, Kamera und Lautsprecher wählen', 'aria-label': 'Geräte', on: { click: () => void this.devices() } }, zeichen('geraete'), h('span', {}, 'Geräte')), this.inviteBtn, button('Gehen', () => this.leave(), 'knopf dunkel'))),
      this.slips, this.field, this.bar, this.live);
    this.room = new Room({ ...o.room, events: {
      onPhase: (p, r) => { if (p === 'ended') this.finish(r ?? 'left'); else { this.o.onChange?.(); this.draw(); } },
      onRelay: () => this.draw(), onKnocks: () => { this.showKnocks(); this.draw(); }, onPeople: () => { this.o.onChange?.(); this.draw(); },
      onTrack: (id, k, t) => this.track(id, k, t),
      onLink: (id, s) => { const p = this.people.get(id); if (p) { if (s === 'weg' && p.link !== 'weg') this.say(p.name + ' ist gerade nicht erreichbar.'); if (s === 'da' && p.link === 'kommt') this.say(p.name + ' sitzt am Tisch.'); p.link = s; } if (s === 'weg') this.sound.remove(id); this.draw(); },
      onReady: (id) => { for (const e of this.state.snapshot()) this.room.sendTo(id, { k: 'st', e }); if (this.whisper === id) this.room.sendTo(id, { k: 'fl', an: true }); },
      onData: (id, m) => this.data(id, m), onCode: (id, c) => { if (c) this.codes.set(id, c); else this.codes.delete(id); this.menu?.(); },
      onGone: (id) => { this.forget(id); this.draw(); },
    } });
    this.dev.onMic = (t) => { this.room.setMic(t); this.sound.setOwn(t); this.voice(); this.publish(); };
    this.dev.onCam = (t) => { this.room.setVideo(t); const me = this.people.get(this.room.id); if (me) show(me.video, t); this.publish(); };
    this.dev.onScreen = (t) => { this.room.setScreen(t); if (t) this.screens.set(this.room.id, t); else this.screens.delete(this.room.id); this.publish(); };
    this.sound.onBlocked = (b) => { this.blocked = b; this.draw(); };
    this.ro = new ResizeObserver(() => this.layout()); this.poll = setInterval(() => this.listen(), 90);
    addEventListener('blur', this.lostFocus); document.addEventListener('visibilitychange', this.visible); this.el.addEventListener('keydown', this.key);
  }

  /** Hinsetzen: sofort den Tisch zeigen, Geräte kommen dazu, sobald sie da sind */
  async sit(audio: boolean, video: boolean): Promise<void> {
    this.mic = audio; this.cam = video;
    this.o.root.append(this.el); this.ro.observe(this.field); this.room.start(); this.publish(); this.draw(); this.visible();
    this.sound.unlock(); const out = picked().out; if (out) void this.sound.output(out);
    if (this.dev.mic) this.dev.onMic(this.dev.mic); if (this.dev.cam) this.dev.onCam(this.dev.cam);
    const a = !this.dev.mic && !this.dev.micTrouble, v = video && !this.dev.cam && !this.dev.camTrouble;
    if (a || v) await this.dev.take(a, v);
    this.draw();
  }
  /** Leere Stühle für Gerufene */
  calling(l: { id: string; name: string; text: string }[]): void { this.calls = l; this.draw(); }
  get seatedNames(): string[] { return [...this.met.values()]; }
  get alone(): boolean { return this.order.length <= 1; }

  /* ---------- Ereignisse ---------- */
  private data(id: string, m: Record<string, unknown>): void {
    const p = this.people.get(id);
    if (m.k === 'fl') { if (p) { p.whispersMe = m.an === true; if (p.whispersMe) this.say(p.name + ' flüstert dir zu.'); this.draw(); } return; }
    if (m.k !== 'st') return;
    const was = this.state.presence(id), keys = this.state.merge(id, m.e);
    if (!keys.length) return;
    const now = this.state.presence(id);
    if (p && now) {
      if (now.hand && !was?.hand) this.say(p.name + ' meldet sich.');
      if (now.away && !was?.away) this.say(p.name + ' ist aufgestanden.');
      if (now.whisper && !was?.whisper && !p.whispersMe) this.say(p.name + ' flüstert.');
      if (now.screen && !was?.screen) this.say(p.name + ' zeigt den Bildschirm.');
    }
    for (const k of keys) if (/^n\/[^/]+$/.test(k)) { const n = this.state.knots().find((x) => 'n/' + x.id === k); if (n) this.say(`${this.tier(n).name} knüpft: ${KIND[n.art]}. ${n.t}`); }
    this.draw(); this.open_?.refresh();
  }
  private track(id: string, k: string, t: MediaStreamTrack): void {
    if (k === 'audio') this.sound.add(id, t); else if (k === 'video') this.video.set(id, t); else this.screens.set(id, t);
    const p = this.people.get(id); if (p && k === 'video') show(p.video, t);
    this.draw();
  }
  private forget(id: string): void {
    const p = this.people.get(id); if (p) this.say(p.name + ' ist gegangen.');
    this.sound.remove(id); this.video.delete(id); this.screens.delete(id); this.codes.delete(id); this.state.forget(id);
    if (this.whisper === id) this.interrupted();
  }
  private put(key: string, v: unknown): boolean { const e = this.state.set(key, v); if (e) { this.room.broadcast({ k: 'st', e: [e] satisfies Entry[] }); this.draw(); } return !!e; }
  private publish(): void {
    this.put('d/' + this.room.id, { mic: this.mic && !this.up && !!this.dev.mic, cam: this.cam && !this.up && !!this.dev.cam, away: this.up, whisper: !!this.whisper, screen: !!this.dev.screen, hand: this.hand, writes: this.writes } satisfies Presence);
    this.draw();
  }
  private say(t: string): void { setText(this.live, t); }

  /* ---------- Stimme ---------- */
  private voice(): void { this.room.setVoice(this.mic && !this.up, this.whisper); }
  private startWhisper(id: string, holding: boolean): void {
    const p = this.people.get(id); if (!p || this.up) return;
    if (this.whisper && this.whisper !== id) this.room.sendTo(this.whisper, { k: 'fl', an: false });
    if (!this.mic || !this.dev.mic) { this.mic = !!this.dev.mic; if (!this.mic) { this.note('fluester-aus', 'Zum Flüstern brauchst du ein Mikrofon.', [], 5000); return; } }
    this.whisper = id; this.holding = holding; this.voice(); this.room.sendTo(id, { k: 'fl', an: true });
    this.say(`Du flüsterst mit ${p.name}. Die anderen hören nichts.`); this.tipDone(); this.publish();
  }
  private endWhisper(): void {
    if (!this.whisper) return;
    this.room.sendTo(this.whisper, { k: 'fl', an: false }); this.whisper = null; this.holding = false; 
    this.voice(); this.say('Alle hören dich wieder.'); this.publish();
  }
  /** Unterbrochen (Fenster weg, Person weg): nie plötzlich laut werden, sondern stumm */
  private interrupted(): void { if (!this.whisper) return; this.mic = false; this.endWhisper(); this.say('Flüstern unterbrochen. Dein Mikro ist jetzt aus.'); this.note('unterbrochen', 'Flüstern unterbrochen. Zur Sicherheit ist dein Mikro aus.', [['Mikro an', () => { this.mic = true; this.voice(); this.publish(); this.unnote('unterbrochen'); }]]); }
  private lostFocus = (): void => { if (this.holding) this.interrupted(); };
  private visible = (): void => {
    if (document.visibilityState !== 'visible') return;
    const w = (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock;
    w?.request('screen').then((x) => { if (this.dead) void x.release(); else this.wake = x; }).catch(() => {});
    this.draw();
  };
  private key = (e: KeyboardEvent): void => { if (e.key === 'Escape' && this.whisper && !this.el.querySelector('dialog[open]')) { e.preventDefault(); this.endWhisper(); } };

  private listen(): void {
    const t = Date.now(), n = this.order.length; let someone = false, laut = '', max = 0;
    for (const p of this.people.values()) {
      if (p.call) continue;
      const pr = this.state.presence(p.id);
      const v = p.me ? (this.mic && !this.up && !this.whisper ? this.sound.ownLevel() : 0) : pr?.away ? 0 : this.sound.level(p.id);
      if (v > 0.16) { p.talkUntil = t + 900; someone = true; this.zuletzt.set(p.id, t); if (v > max) { max = v; laut = p.id; } if (p.me) { this.ownTalk += 0.09; if (this.hand && this.ownTalk > 3) { this.hand = 0; this.publish(); } } else if (n > AM_TISCH && !this.vorn.includes(p.id)) this.draw(); }
      this.thread.level(p.id, v > 0.1 ? v : 0);
      const talks = p.talkUntil > t; if (p.el.classList.contains('spricht') !== talks) p.el.classList.toggle('spricht', talks);
      if (!p.me) { const d = this.between(p.id, this.room.id); this.sound.place(p.id, p.whispersMe ? 1 : Math.max(loudness(Math.hypot(d.x, d.y), n), talks ? 0.6 : 0), side(d.vx)); }
    }
    if (someone) this.thread.talk += 0.09;
    /* Es gibt nur einen Faden: Er bleibt bei der Person, die gerade spricht, bis sie aufhört. Wer dazwischenredet, bekommt einen Rand in Tinte. */
    if (!((this.people.get(this.redner)?.talkUntil ?? 0) > t)) this.redner = laut;
    this.wrap();
  }
  private wrap(): void {
    const zu = [...this.people.values()].find((p) => p.whispersMe), dran = this.state.hands(this.order)[0];
    const um = this.whisper ? [this.room.id, this.whisper] : zu ? [this.room.id, zu.id] : this.redner ? [this.redner] : dran ? [dran] : this.room.phase !== 'seated' && !this.room.isHost ? [this.room.id] : [];
    for (const p of this.people.values()) p.el.classList.toggle('am-faden', um.includes(p.id)); this.thread.um_(um);
  }

  /* ---------- Plätze ----------
     Gemeinsam ist nur der Tisch als Kreis: Plätze gleichmäßig verteilt, dazu bei jeder Person, wie weit sie mit dem Stuhl
     an der Kante entlanggerückt ist. So bleibt die Mitte immer frei.
     Jede Person sieht den Tisch von ihrem Platz aus: sie selbst sitzt unten. */
  private homeAngle(id: string): number { return 2 * Math.PI * Math.max(0, this.order.indexOf(id)) / Math.max(1, this.order.length); }
  private angle(id: string): number { return this.homeAngle(id) + this.state.seat(id); }
  private unit(id: string): P2 { const a = this.angle(id); return { x: Math.cos(a), y: Math.sin(a) }; }
  private turn(p: P2): P2 { const a = Math.PI / 2 - this.homeAngle(this.room.id), c = Math.cos(a), s = Math.sin(a); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; }
  private between(a: string, b: string): { x: number; y: number; vx: number } { const p = this.unit(a), q = this.unit(b), d = { x: p.x - q.x, y: p.y - q.y }; return { ...d, vx: this.turn(d).x }; }

  private draw(): void { if (this.drawing || this.dead) return; this.drawing = true; queueMicrotask(() => { this.drawing = false; if (!this.dead) this.render(); }); }
  private render(): void {
    const now = Date.now(), seats: { id: string; name: string; me: boolean; call?: string }[] = [];
    const here = new Set(this.room.present().map((p) => p.id));
    for (const p of this.room.people) {
      const me = p.id === this.room.id;
      if (here.has(p.id)) this.away.delete(p.id); else if (!this.away.has(p.id)) { this.away.set(p.id, now); setTimeout(() => this.draw(), 90_500); }
      if (!me && now - (this.away.get(p.id) ?? now) > 90_000) continue;
      if (!me) this.met.set(p.id, p.name);
      seats.push({ id: p.id, name: p.name, me });
    }
    for (const c of this.calls) seats.push({ id: c.id, name: c.name, me: false, call: c.text });
    for (const [id, p] of this.people) if (!seats.some((s) => s.id === id)) { this.people.delete(id); if (p.call) { p.el.remove(); continue; } p.el.classList.add('geht'); p.el.inert = true; p.el.setAttribute('aria-hidden', 'true'); setTimeout(() => p.el.remove(), 300); } // auf den leeren Stuhl setzt sich gleich jemand
    for (const s of seats) if (!this.people.has(s.id)) this.people.set(s.id, this.build(s));
    this.order = seats.map((s) => s.id);
    if (this.count !== seats.length) { this.count = seats.length; const near = this.near; if (near && this.people.has(near) && seats.length > 1) this.moveNear(near); else { this.near = null; this.put('s/' + this.room.id, [0]); } }
    const hands = this.state.hands(this.order);
    for (const s of seats) this.dress(this.people.get(s.id)!, hands);
    const others = seats.filter((s) => !s.me && !s.call).map((s) => s.name);
    setText(this.sub, others.length ? 'mit ' + names(others) : '');
    if (this.inviteBtn) this.inviteBtn.hidden = seats.length >= 6;
    this.el.classList.toggle('fluestert', !!this.whisper); this.el.classList.toggle('vor-der-tuer', this.door); this.el.dataset.personen = String(seats.length);
    this.wrap(); this.renderCards(); this.renderKnots(); this.renderBar(hands); this.renderCenter(others.length); this.renderNotes(others.length); this.layout();
  }

  /** Gäste stehen vor der Tür, bis man sie hereinlässt */
  private get door(): boolean { return this.room.phase !== 'seated' && !this.room.isHost && this.room.people.length < 2; }

  private build(s: { id: string; name: string; me: boolean; call?: string }): Person {
    const video = h('video', { muted: true, autoplay: true, playsInline: true, 'aria-hidden': 'true', tabindex: '-1' }); video.setAttribute('playsinline', '');
    const label = h('b', {}), state = h('span', {}), turn = h('span', { class: 'reihe' });
    const el = h('button', { type: 'button', class: 'person' + (s.me ? ' ich' : ''), 'data-form': String([...s.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 4) },
      h('span', { class: 'bild' }, h('span', { class: 'initial', 'aria-hidden': 'true' }, [...s.name][0]?.toUpperCase() ?? '?'), video), h('span', { class: 'schild' }, label, state, turn));
    const p: Person = { ...s, el, video, label, state, turn, x: -1, y: -1, size: 0, talkUntil: 0, link: this.room.linkOf(s.id), whispersMe: false };
    if (s.me) { this.dragMe(p); show(video, this.dev.cam); } else if (!s.call) { this.holdable(p); show(video, this.video.get(s.id) ?? null); }
    this.peopleEl.append(el);
    return p;
  }
  private dress(p: Person, hands: string[]): void {
    const pr = this.state.presence(p.id), n = this.order.length, q = hands.indexOf(p.id);
    const cam = p.me ? this.cam && !this.up && !!this.dev.cam : !!pr?.cam && p.link !== 'weg' && p.link !== 'kommt';
    p.el.classList.toggle('mit-bild', cam); p.el.classList.toggle('weg', !!pr?.away || p.link === 'weg' && !p.me); p.el.classList.toggle('leer', !!p.call); 
    p.el.classList.toggle('vertraut', p.whispersMe || this.whisper === p.id);
    const st = p.call ?? (this.door ? '' : !p.me && p.link === 'kommt' ? 'setzt sich' : !p.me && p.link === 'weg' ? 'nicht erreichbar' : pr?.away ? 'aufgestanden' : p.whispersMe ? 'flüstert dir zu' : this.whisper === p.id ? 'hört nur dich' : pr?.whisper ? 'flüstert' : !p.me && p.link === 'schwach' ? 'schwaches Netz' : pr && !pr.mic ? 'stumm' : '');
    const who = p.me ? 'Du' : p.name;
    /* Unter dem Namen steht genau eine Sache: was stört, sonst der Platz in der Reihe, sonst stumm */
    const reihe = q < 0 ? '' : q ? `${q + 1}. in der Reihe` : p.me ? 'du bist dran' : 'ist dran', zeigt = !!reihe && (!st || st === 'stumm');
    setText(p.label, who); setText(p.state, zeigt ? '' : st); setText(p.turn, reihe); p.turn.hidden = !zeigt; p.el.classList.toggle('dran', q === 0 && zeigt);
    const how = p.me ? 'Dein Platz. Mit den Pfeiltasten rückst du am Tisch entlang.' : n > 2 ? `${p.name}. Leertaste gedrückt halten zum Flüstern, Eingabe für mehr.` : `${p.name}. Eingabe für mehr.`;
    p.el.setAttribute('aria-label', p.call ? `${p.name}, ${st}` : how + (st || reihe ? ` (${[st, reihe].filter(Boolean).join(', ')})` : ''));
    p.el.title = p.me ? n > 2 ? 'Zieh dich am Tisch entlang zu jemandem hin' : '' : p.call ? '' : n > 2 ? 'Gedrückt halten: flüstern' : '';
    (p.el as HTMLButtonElement).disabled = !!p.call;
  }

  private layout(): void {
    const W = this.field.clientWidth, H = this.field.clientHeight; if (!W || !H) return;
    const me = this.room.id, box = (e: HTMLElement, f: Feld) => Object.assign(e.style, { left: f.x.toFixed(1) + 'px', top: f.y.toFixed(1) + 'px', width: f.w.toFixed(1) + 'px', height: f.h.toFixed(1) + 'px' });
    if (this.door) {
      const f = flur(W, H), p = this.people.get(me); this.plan = null; box(this.tuerEl, f.tuer); box(this.center, { x: Math.max(16, W / 2 - 230), y: f.text, w: Math.min(W - 32, 460), h: H - f.text });
      if (p) { p.x = f.ich.x; p.y = f.ich.y; p.size = f.ich.d; this.seat(p, 0); }
      this.thread.layout({ bahn: f.bahn, von: f.von, lang: f.lang, orte: new Map([[me, { u: f.ich.u, d: f.ich.d }]]), fest: [] }); return;
    }
    const max = amTisch(W, H); this.vorn = vorne(this.order, me, (i) => this.zuletzt.get(i) ?? 0, this.vorn, this.order.length > AM_TISCH ? max : AM_TISCH);
    const ganz = this.vorn.length === this.order.length, runde = [me, ...this.vorn.filter((i) => i !== me)].filter((i) => this.people.has(i));
    const sitze: Sitz[] = runde.map((id, i) => ({ id, f: ganz ? (((this.angle(id) - this.homeAngle(me)) / (2 * Math.PI)) % 1 + 1) % 1 : i / runde.length }));
    const v = this.papers.get('schirm')?.el.querySelector('video'), schirm = v ? (v.videoWidth ? clamp(v.videoWidth / v.videoHeight, 0.4, 3) : 1.6) : null;
    const plan = ordne({ W, H, sitze, raenge: this.order.filter((i) => !runde.includes(i)), schirm, ablage: !!schirm && this.state.cards().length > 0, fest: this.dragging || (this.state.seat(me) ? me : null) }); this.plan = plan;
    for (const q of plan.plaetze) { const p = this.people.get(q.id)!; p.x = q.x; p.y = q.y; p.size = q.d; this.seat(p, q.rang); }
    box(this.plate, plan.platte); this.plate.style.borderRadius = plan.platte.r ? plan.platte.r + 'px' : ''; box(this.center, plan.mitte);
    /* Die Spule steht rechts neben einem selbst, wo gerade Platz ist; von dort läuft der Faden einmal herum */
    const klein = Math.min(W, H) < 430; this.field.classList.toggle('eng', klein); this.layCards(plan);
    const soll = 0.92 + plan.dreh, zettel = [...this.papers.entries()].filter(([id, c]) => id !== 'schirm' && !c.el.hidden && id !== this.dragging).map(([, c]) => ({ x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h })), sp = klein ? spulenOrt(plan, soll, 26, 32, zettel) : spulenOrt(plan, soll, 36, 44, zettel), u0 = sp?.u ?? soll; this.rolle.hidden = !sp;
    if (sp) this.rolle.style.transform = `translate(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px)`;
    const lang = this.order.length === 1 ? 0.36 : !sp ? 1 : 1 - 26 / umfang(plan.bahn), fest = this.placeKnots(plan, u0, lang, sp ? { x: sp.x + 22, y: sp.y + 24 } : stelle(plan.bahn, u0));
    this.thread.layout({ bahn: plan.bahn, von: u0, lang, orte: new Map(plan.plaetze.filter((q) => !q.rang && !this.people.get(q.id)?.call).map((q) => [q.id, { u: q.u, d: q.d }])), fest });
    this.placeTags(plan);
  }
  private seat(p: Person, rang: number): void {
    const first = !p.el.style.transform; if (first) p.el.classList.add('kommt'); p.el.classList.toggle('rang', rang > 0);
    p.el.style.width = p.el.style.height = Math.round(p.size) + 'px'; p.el.style.transform = `translate(${(p.x - p.size / 2).toFixed(1)}px, ${(p.y - p.size / 2).toFixed(1)}px)`;
    if (first) requestAnimationFrame(() => requestAnimationFrame(() => p.el.classList.remove('kommt')));
  }

  /** Mit dem Stuhl neben jemanden rücken, auf der Seite, von der man kommt */
  private moveNear(id: string): void {
    if (!this.people.has(id)) return;
    this.near = id;
    const d = wrap(this.angle(this.room.id) - this.angle(id)), gap = Math.min(0.56, 2 * Math.PI / this.order.length * 0.7);
    this.put('s/' + this.room.id, [wrap(this.angle(id) + (d >= 0 ? gap : -gap) - this.homeAngle(this.room.id))]); this.tipDone();
  }
  /** Punkt im Feld; der Stuhl bleibt an der Tischkante */
  private moveTo(x: number, y: number): void { const p = this.plan; if (!p || p.schirm || this.order.length > AM_TISCH) return; this.put('s/' + this.room.id, [wrap(2 * Math.PI * (naechste(p.bahn, x, y) - p.dreh))]); }
  private settle(): void {
    if (Math.abs(this.state.seat(this.room.id)) < 0.16) { this.near = null; this.put('s/' + this.room.id, [0]); return; }
    const d = this.order.filter((i) => i !== this.room.id && !this.people.get(i)?.call).map((i) => ({ i, d: this.between(i, this.room.id) })).sort((p, q) => Math.hypot(p.d.x, p.d.y) - Math.hypot(q.d.x, q.d.y))[0];
    this.near = d ? d.i : null; if (d) this.say(`Du sitzt jetzt am nächsten bei ${this.people.get(d.i)?.name}.`); this.tipDone();
  }
  private dragMe(p: Person): void {
    let sx = 0, sy = 0, on = false, moved = false;
    p.el.addEventListener('pointerdown', (e) => { if (e.button) return; on = true; moved = false; sx = e.clientX; sy = e.clientY; p.el.setPointerCapture(e.pointerId); });
    p.el.addEventListener('pointermove', (e) => {
      if (!on) return; const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && (Math.hypot(dx, dy) < 6 || this.order.length < 3 || !!this.plan?.schirm)) return;
      if (!moved) { moved = true; this.dragging = p.id; p.el.classList.add('gegriffen'); }
      const r = this.field.getBoundingClientRect(); this.moveTo(e.clientX - r.left, e.clientY - r.top);
    });
    const up = () => { if (!on) return; on = false; if (moved) { this.dragging = ''; p.el.classList.remove('gegriffen'); this.settle(); this.layout(); } else this.meMenu(); };
    p.el.addEventListener('pointerup', up); p.el.addEventListener('pointercancel', () => { on = false; this.dragging = ''; p.el.classList.remove('gegriffen'); });
    p.el.addEventListener('keydown', (e) => {
      const d = ({ ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -70], ArrowDown: [0, 70] } as Record<string, [number, number]>)[e.key];
      if (d) { e.preventDefault(); if (this.order.length < 3) return; this.moveTo(p.x + d[0], p.y + d[1]); this.settle(); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.meMenu(); }
    });
  }
  private holdable(p: Person): void {
    let t: ReturnType<typeof setTimeout> | undefined, sx = 0, sy = 0, down = false, held = false;
    const begin = () => { held = true; if (this.order.length > 2) this.startWhisper(p.id, true); };
    const end = () => { clearTimeout(t); t = undefined; if (!down) return; down = false; if (!held) this.personMenu(p); else if (this.whisper === p.id && this.holding) this.endWhisper(); };
    p.el.addEventListener('pointerdown', (e) => { if (e.button) return; down = true; held = false; sx = e.clientX; sy = e.clientY; p.el.setPointerCapture(e.pointerId); if (this.order.length > 2) t = setTimeout(begin, HOLD); });
    p.el.addEventListener('pointermove', (e) => { if (t && !held && Math.hypot(e.clientX - sx, e.clientY - sy) > 14) { clearTimeout(t); t = undefined; } });
    p.el.addEventListener('pointerup', end);
    p.el.addEventListener('pointercancel', () => { clearTimeout(t); down = false; if (held && this.holding) this.interrupted(); });
    p.el.addEventListener('contextmenu', (e) => e.preventDefault());
    p.el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.personMenu(p); return; }
      if (e.key !== ' ') return; e.preventDefault(); if (e.repeat || down) return;
      down = true; held = false; if (this.order.length > 2) t = setTimeout(begin, HOLD);
    });
    p.el.addEventListener('keyup', (e) => { if (e.key === ' ') { e.preventDefault(); end(); } });
    p.el.addEventListener('blur', () => { if (down && held && this.holding) this.interrupted(); clearTimeout(t); down = false; });
  }
  private personMenu(p: Person): void {
    if (p.call) return;
    const box = h('div', { class: 'wahl' });
    const fill = () => {
      const n = this.order.length, code = this.codes.get(p.id);
      box.replaceChildren(
        ...(n > 2 ? [choice(this.whisper === p.id ? 'Wieder laut sprechen' : 'Flüstern', this.whisper === p.id ? 'Alle hören dich wieder.' : `Nur ${p.name} hört dich, bis du wieder laut sprichst. Schneller: ${p.name} gedrückt halten.`, () => { s.close(); if (this.whisper === p.id) this.endWhisper(); else this.startWhisper(p.id, false); })] : []),
        this.near === p.id ? choice('Zurück an deinen Platz', 'Alle sind wieder gleich weit weg.', () => { s.close(); this.goHome(); }) : choice('Näher rücken', `Du hörst ${p.name} lauter und umgekehrt.`, () => { s.close(); this.moveNear(p.id); this.settle(); }),
        h('div', { class: 'code' }, h('p', {}, 'Sicherheitscode'), h('strong', {}, code ?? 'entsteht mit der Verbindung'), h('p', { class: 'klein' }, `Lest euch die Zahl vor. Ist sie bei ${p.name} gleich, sitzt niemand dazwischen.`)),
        ...(this.room.isHost ? [choice('Vom Tisch bitten', `Die Verbindung zu ${p.name} wird getrennt.`, () => { s.close(); this.room.dismiss(p.id); })] : []),
      );
    };
    const s = sheet(this.el, p.name, [box], { cls: 'neben', onClose: () => { this.menu = null; } });
    this.menu = fill; fill(); beside(s.el, p, this.field);
  }
  private goHome(): void { this.near = null; this.put('s/' + this.room.id, [0]); this.say('Du sitzt wieder an deinem Platz.'); }
  private meMenu(): void {
    if (this.order.length < 2) return;
    const others = this.order.filter((i) => i !== this.room.id && !this.people.get(i)?.call), me = this.people.get(this.room.id)!;
    const s = sheet(this.el, 'Dein Platz', [h('div', { class: 'wahl' }, h('p', { class: 'klein' }, others.length > 1 ? 'Zieh dich am Tisch entlang zu jemandem hin. Wer nebeneinander sitzt, hört sich lauter.' : 'Wer näher sitzt, hört sich lauter.'),
      ...others.filter((i) => i !== this.near).map((i) => choice('Näher zu ' + this.people.get(i)!.name, '', () => { s.close(); this.moveNear(i); this.settle(); })),
      this.near ? choice('Zurück an deinen Platz', '', () => { s.close(); this.goHome(); }) : null)], { cls: 'neben' });
    beside(s.el, me, this.field);
  }

  /* ---------- Zettel auf dem Tisch ---------- */
  private sharer(): string | null { for (const id of this.order) if (this.state.presence(id)?.screen && this.screens.has(id)) return id; return null; }
  private renderCards(): void {
    const seen = new Set<string>();
    const sh = this.sharer();
    if (sh) {
      seen.add('schirm'); let c = this.papers.get('schirm');
      if (!c) { const v = h('video', { muted: true, autoplay: true, playsInline: true }); v.setAttribute('playsinline', ''); const cap = h('span', { class: 'unter' }, h('b', {}), h('span', {}, 'Größer')); c = { el: h('button', { type: 'button', class: 'schirm neu', on: { click: () => this.enlarge() } }, v, cap), body: cap, x: 0, y: 0, w: 0, h: 0 }; v.addEventListener('resize', () => this.layout()); this.cardsEl.append(c.el); settleIn(c.el); }
      const v = c.el.querySelector('video')!; show(v, this.screens.get(sh)!);
      const who = sh === this.room.id ? 'Alle sehen deinen Bildschirm' : `Bildschirm von ${this.people.get(sh)?.name}`;
      setText(c.body.firstElementChild!, who); c.el.setAttribute('aria-label', who + '. Vergrößern'); this.papers.set('schirm', c);
    }
    for (const k of this.state.cards()) {
      seen.add(k.id); let c = this.papers.get(k.id);
      if (!c) { const body = h('span', { class: 'inhalt' }), el = h('button', { type: 'button', class: 'zettel neu' }, body); c = { el, body, x: 0, y: 0, w: 0, h: 0 }; this.papers.set(k.id, c); this.cardsEl.append(el); this.dragCard(k.id, c); settleIn(el); }
      c.el.dataset.papier = k.paper; c.el.style.zIndex = String(1 + k.z % 100000);
      const writer = this.order.find((i) => i !== this.room.id && this.state.presence(i)?.writes === k.id), wname = writer ? this.people.get(writer)?.name : undefined;
      const [first, ...rest] = (k.text || (k.art === 'liste' ? 'Liste' : 'Leerer Zettel')).split('\n');
      const sig = JSON.stringify([k.text, k.items, wname]);
      if (c.el.dataset.sig !== sig) {
        c.el.dataset.sig = sig;
        c.body.replaceChildren(h('b', {}, first ?? ''), ...(k.art === 'liste' ? [h('span', { class: 'punkte' }, ...k.items.slice(0, 5).map((i) => h('span', { class: i.done ? 'fertig' : '' }, i.t || '…')), k.items.length > 5 ? h('i', {}, `und ${k.items.length - 5} weitere`) : null)] : rest.length ? [h('span', { class: 'text' }, rest.join('\n').trim())] : []), ...(wname ? [h('i', { class: 'schreibt' }, wname + ' schreibt')] : []));
      }
      c.el.setAttribute('aria-label', `${k.art === 'liste' ? 'Liste' : 'Zettel'}: ${(first ?? '').slice(0, 80)}. Eingabe nimmt ihn in die Hand, Pfeiltasten verschieben.`);
    }
    for (const [id, c] of this.papers) if (!seen.has(id)) { this.papers.delete(id); c.el.classList.add('neu'); setTimeout(() => c.el.remove(), 260); if (this.open_?.id === id) this.open_.close(); }
  }
  /** Zettel dorthin legen, wo sie hingehören, aber immer auf den freien Teil der Platte und nie übereinander. Passt das nicht, liegen sie
      in Reihen; was dann noch übrig ist, steckt im letzten Feld. Liegt ein Bildschirm da, liegen sie als Streifen darunter. */
  private layCards(plan: Plan): void {
    const s = this.papers.get('schirm'); if (s && plan.schirm) { const f = plan.schirm; Object.assign(s, { x: f.x + f.w / 2, y: f.y + f.h / 2, w: f.w, h: f.h }); s.el.style.width = f.w.toFixed(1) + 'px'; s.el.style.height = f.h.toFixed(1) + 'px'; put(s, false); }
    const all = this.state.cards(), cs = all.map((k) => ({ k, c: this.papers.get(k.id)! })).filter((x) => x.c), M = plan.ablage ?? plan.mitte, streifen = !!plan.ablage;
    this.field.classList.toggle('streifen', streifen);
    const form = (w: number, hh: number) => { this.cardsEl.style.setProperty('--zb', Math.floor(w) + 'px'); this.cardsEl.style.setProperty('--zh', Math.floor(hh) + 'px'); const z = Math.max(0, Math.floor((hh - 44) / 20)); this.cardsEl.style.setProperty('--zl', String(Math.min(5, z > 2 ? z - 1 : z))); this.cardsEl.classList.toggle('zweizeilig', z > 2); this.cardsEl.classList.toggle('nur-titel', z < 1); };
    let over = 0;
    const reihen = (w0: number, h0: number, k = 8) => {
      const sp = Math.max(1, Math.min(cs.length, Math.floor((M.w + k) / (w0 + k)))), ze = Math.max(1, Math.min(Math.ceil(cs.length / sp), Math.floor((M.h + k) / (h0 + k)))), cap = sp * ze, w = Math.min(220, (M.w - (sp - 1) * k) / sp), hh = Math.min(150, (M.h - (ze - 1) * k) / ze), show_ = cs.length > cap ? Math.max(0, cap - 1) : cs.length;
      form(w, hh); over = cs.length - show_; const zeilen = Math.ceil(Math.min(cap, cs.length) / sp), ort = (i: number) => { const z = Math.floor(i / sp), inZ = Math.min(sp, Math.min(cap, cs.length) - z * sp); return { x: M.x + M.w / 2 + (i % sp - (inZ - 1) / 2) * (w + k), y: M.y + M.h / 2 + (z - (zeilen - 1) / 2) * (hh + k) }; };
      cs.forEach(({ c }, i) => { c.el.hidden = i >= show_; Object.assign(c, { w, h: hh }, ort(i)); }); if (over) { const o = ort(show_), m = { el: this.mehr, body: this.mehr, w, h: hh, ...o }; Object.assign(this.mehr.style, { width: w + 'px', height: hh + 'px' }); put(m, false); }
    };
    if (streifen) reihen(112, 40);
    else if (cs.length) {
      const w = clamp(M.w * 0.3, Math.min(118, M.w), 196), ch = clamp(M.h * 0.6, 52, 138); form(w, ch);
      for (const { k, c } of cs) { c.el.hidden = false; if (this.dragging === k.id) continue; c.w = w; c.h = Math.min(ch, c.el.offsetHeight || ch); c.x = M.x + M.w / 2 + k.x * (M.w - w) / 2; c.y = M.y + M.h / 2 + k.y * (M.h - c.h) / 2; }
      const rein = (c: Paper) => { c.x = clamp(c.x, M.x + c.w / 2, M.x + M.w - c.w / 2); c.y = clamp(c.y, M.y + c.h / 2, Math.max(M.y + c.h / 2, M.y + M.h - c.h / 2)); };
      for (let i = 0; i < 40; i++) for (const { k, c } of cs) { if (this.dragging === k.id) continue; for (const o of cs) if (o.c !== c) apart(c, o.c, o.k.id === this.dragging ? 0 : 0.5); rein(c); if (i > 20) for (const o of cs) if (o.c !== c && this.dragging !== o.k.id) rein(o.c); }
      const f = (c: Paper): Feld => ({ x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h }); if (!this.dragging && cs.some((a, i) => cs.slice(i + 1).some((b) => stossen(f(a.c), f(b.c), -1)))) reihen(94, 44);
    }
    this.mehr.hidden = !over; if (over) { setText(this.mehr, `und ${over} weitere`); }
    for (const { k, c } of cs) if (this.dragging !== k.id) put(c, false);
  }
  private fromPx(x: number, y: number, c: Paper): [number, number] { const M = this.plan?.mitte; return M ? [clamp((x - M.x - M.w / 2) / Math.max(20, (M.w - c.w) / 2), -1, 1), clamp((y - M.y - M.h / 2) / Math.max(20, (M.h - c.h) / 2), -1, 1)] : [0, 0]; }
  /** alles, was auf dem Tisch liegt, als Liste */
  private cardSheet(): void { const s = sheet(this.el, 'Auf dem Tisch', [h('div', { class: 'wahl' }, ...this.state.cards().map((k) => choice((k.text.split('\n')[0] || (k.art === 'liste' ? 'Liste' : 'Leerer Zettel')).slice(0, 90), k.art === 'liste' ? `Liste, ${k.items.length} Punkte` : 'Zettel', () => { s.close(); this.lift(k.id); })))], { cls: 'hoch' }); }
  private topZ(): number { return this.state.cards().reduce((m, c) => Math.max(m, c.z), 0) + 1; }
  private dragCard(id: string, c: Paper): void {
    let on = false, moved = false, sx = 0, sy = 0, vx = 0, last = 0, sent = 0;
    c.el.addEventListener('pointerdown', (e) => { if (e.button) return; on = true; moved = false; sx = e.clientX; sy = e.clientY; c.el.setPointerCapture(e.pointerId); });
    c.el.addEventListener('pointermove', (e) => {
      if (!on) return; const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && (Math.hypot(dx, dy) < 6 || !!this.plan?.ablage)) return;
      if (!moved) { moved = true; this.dragging = id; c.el.classList.add('gegriffen'); c.el.style.zIndex = '200000'; }
      sx = e.clientX; sy = e.clientY; c.x = clamp(c.x + dx, 30, this.field.clientWidth - 30); c.y = clamp(c.y + dy, 24, this.field.clientHeight - 24);
      const t = performance.now(); vx = vx * 0.7 + (dx / Math.max(8, t - last)) * 0.3; last = t; put(c, true, clamp(vx * 5, -5, 5));
      if (t - sent > 70) { sent = t; this.put(`k/${id}/x`, [...this.fromPx(c.x, c.y, c), this.state.card(id)?.z ?? 1]); }
    });
    const up = (cancel: boolean) => { if (!on) return; on = false; if (!moved) { if (!cancel) this.lift(id); return; } this.dragging = ''; c.el.classList.remove('gegriffen'); this.put(`k/${id}/x`, [...this.fromPx(c.x, c.y, c), this.topZ()]); this.layout(); };
    c.el.addEventListener('pointerup', () => up(false)); c.el.addEventListener('pointercancel', () => up(true));
    c.el.addEventListener('keydown', (e) => {
      const d = ({ ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] } as Record<string, [number, number]>)[e.key];
      if (d) { e.preventDefault(); this.put(`k/${id}/x`, [...this.fromPx(c.x + d[0], c.y + d[1], c), this.topZ()]); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.lift(id); }
    });
  }
  /** Neuen Zettel auf einen freien Fleck legen */
  private place(l: Laid): string {
    const id = shortId(), taken = this.state.cards();
    const free = SLOTS.map((s) => ({ s, d: Math.min(9, ...taken.map((c) => Math.hypot(c.x - s.x, c.y - s.y))) })), spot = (free.find((f) => f.d > 0.3) ?? free.sort((a, b) => b.d - a.d)[0]!).s;
    if (!this.put('k/' + id, { art: l.art, by: this.room.id, paper: PAPERS.includes(l.paper) ? l.paper : 'weiss' })) { this.note('voll', `Mehr als ${LIMITS.cards} Zettel passen nicht auf den Tisch. Nimm erst einen weg.`, [], 6000); return ''; }
    this.put(`k/${id}/x`, [spot.x, spot.y, this.topZ()]); this.put(`k/${id}/t`, l.text);
    l.items.slice(0, LIMITS.items).forEach((x, i) => this.put(`k/${id}/i/${shortId()}`, { ...x, o: i }));
    this.mine.add(id); return id;
  }
  private async lay(): Promise<void> {
    const to = names(this.order.filter((i) => i !== this.room.id).map((i) => this.people.get(i)!.name)) || 'alle, die noch dazukommen';
    const pick = this.o.pick, list = pick?.list() ?? [], canScreen = 'getDisplayMedia' in (navigator.mediaDevices ?? {});
    const blank = (art: 'notiz' | 'liste') => { s.close(); const id = this.place({ art, paper: art === 'notiz' ? 'butter' : 'weiss', text: '', items: [] }); if (id) this.lift(id); };
    const rows = h('div', { class: 'auswahl' }), search = h('input', { type: 'search', placeholder: 'Suchen', 'aria-label': 'Auf deiner Fläche suchen', on: { input: () => fill() } });
    const fill = () => { const q = search.value.trim().toLowerCase(), hit = list.filter((x) => x.label.toLowerCase().includes(q)).slice(0, 60); rows.replaceChildren(...hit.map((x) => choice(x.label.split('\n')[0]!.slice(0, 90) || 'Ohne Text', x.art, () => { s.close(); void (async () => { if (await pick!.allow(`${x.art} „${(x.label.split('\n')[0] || 'Ohne Text').slice(0, 60)}“`, to) && !this.dead) this.place(x.take()); })(); })), ...(hit.length ? [] : [h('p', { class: 'klein' }, list.length ? 'Nichts gefunden.' : 'Auf deiner Fläche liegt noch nichts.')])); };
    const s = sheet(this.el, 'Auf den Tisch legen', [
      h('div', { class: 'wahl' }, h('p', { class: 'klein' }, `Alle am Tisch sehen es und können darauf schreiben: ${to}.`), choice('Leerer Zettel', '', () => blank('notiz')), choice('Leere Liste', '', () => blank('liste')),
        canScreen ? choice(this.dev.screen ? 'Bildschirm wegnehmen' : 'Bildschirm zeigen', this.dev.screen ? '' : 'Du wählst gleich, welches Fenster.', () => { s.close(); void this.share(to); }) : null),
      ...(pick ? [h('h3', {}, 'Von deiner Fläche'), ...(list.length > 6 ? [search] : []), rows] : [])], { cls: 'hoch' });
    if (pick) fill();
  }
  private async share(to: string): Promise<void> {
    if (this.dev.screen) { this.dev.unshare(); return; }
    if (this.sharer()) { this.note('schirm', 'Es liegt schon ein Bildschirm auf dem Tisch.', [], 5000); return; }
    if (this.o.pick && !(await this.o.pick.allow('Dein Bildschirm, solange du ihn zeigst', to))) return;
    const e = await this.dev.share(); if (e && e !== 'verweigert') this.note('schirm', 'Der Bildschirm lässt sich hier nicht zeigen.', [], 6000);
  }
  private enlarge(): void {
    const sh = this.sharer(); if (!sh) return;
    const v = h('video', { muted: true, autoplay: true, playsInline: true }); v.setAttribute('playsinline', ''); show(v, this.screens.get(sh)!);
    const lupe = h('div', { class: 'lupe' }, v), nah = button('Näher ran', () => { const on = lupe.classList.toggle('nah'); setText(nah, on ? 'Ganz zeigen' : 'Näher ran'); if (on) lupe.scrollTo({ left: (lupe.scrollWidth - lupe.clientWidth) / 2 }); }, 'knopf papier');
    const iphone = v as HTMLVideoElement & { webkitEnterFullscreen?: () => void }, voll = lupe.requestFullscreen ? () => { void (document.fullscreenElement ? document.exitFullscreen() : lupe.requestFullscreen()).catch(() => {}); } : iphone.webkitEnterFullscreen ? () => iphone.webkitEnterFullscreen!() : null;
    const s = sheet(this.el, sh === this.room.id ? 'Dein Bildschirm' : 'Bildschirm von ' + this.people.get(sh)?.name, [lupe, h('footer', {}, sh === this.room.id ? button('Wegnehmen', () => { s.close(); this.dev.unshare(); }, 'knopf leise', { 'aria-label': 'Bildschirm wegnehmen' }) : null, nah, voll ? button('Vollbild', voll, 'knopf dunkel') : null)], { cls: 'gross', close: 'Zurück auf den Tisch', onClose: () => { this.open_ = null; v.srcObject = null; if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); } });
    this.open_ = { id: 'schirm', refresh: () => {}, close: s.close };
    if (innerWidth < 640 && innerHeight > innerWidth) { nah.click(); lupe.scrollTo({ left: 0 }); } // hochkant wäre ganz zeigen nicht größer als auf dem Tisch
  }
  /** Zettel in die Hand nehmen: groß lesen und schreiben. Schreibt gerade jemand anderes, wartet man kurz. */
  private lift(id: string): void {
    const k0 = this.state.card(id); if (!k0 || this.open_) return;
    const busy = h('p', { class: 'klein', role: 'status' }), items = h('div', { class: 'posten' });
    const area = k0.art === 'notiz' ? h('textarea', { rows: 9, 'aria-label': 'Text auf dem Zettel', maxLength: LIMITS.text, placeholder: 'Schreib etwas auf den Zettel' }) : h('input', { type: 'text', 'aria-label': 'Titel der Liste', maxLength: LIMITS.title, placeholder: 'Titel der Liste' });
    const fields = new Map<string, HTMLElement>();
    let t: ReturnType<typeof setTimeout> | undefined, idle: ReturnType<typeof setTimeout> | undefined; const wait = new Map<string, () => void>();
    const flush = () => { clearTimeout(t); for (const f of wait.values()) f(); wait.clear(); };
    const typed = (key: string, f: () => void) => { wait.set(key, f); clearTimeout(t); t = setTimeout(flush, 220); clearTimeout(idle); if (this.writes !== id) { this.writes = id; this.publish(); } idle = setTimeout(() => { if (this.writes === id) { this.writes = ''; this.publish(); } }, 3000); };
    area.addEventListener('input', () => typed('t', () => this.put(`k/${id}/t`, area.value)));
    const row = (i: TableCard['items'][number]) => {
      const box = h('input', { type: 'checkbox', 'aria-label': 'Erledigt', on: { change: () => { const c = cur(i.id); if (c) this.put(`k/${id}/i/${i.id}`, { t: c.t, done: box.checked, o: c.o }); } } });
      const tx = h('input', { type: 'text', 'aria-label': 'Punkt', maxLength: LIMITS.item, on: { input: () => typed('i' + i.id, () => { const c = cur(i.id); if (c) this.put(`k/${id}/i/${i.id}`, { t: tx.value, done: c.done, o: c.o }); }), keydown: (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); flush(); add.focus(); } } } });
      return h('div', { class: 'posten-zeile' }, h('label', { class: 'haken' }, box), tx, button('Weg', () => { wait.delete('i' + i.id); this.put(`k/${id}/i/${i.id}`, null); refresh(); }, 'knopf leise', { 'aria-label': 'Punkt entfernen' }));
    };
    const cur = (i: string) => this.state.card(id)?.items.find((x) => x.id === i);
    const add = h('input', { type: 'text', maxLength: LIMITS.item, placeholder: 'Neuer Punkt', 'aria-label': 'Neuer Punkt', on: { keydown: (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); more(); } } } });
    const more = () => { const v = add.value.trim(), c = this.state.card(id); if (!v || !c || c.items.length >= LIMITS.items) return; add.value = ''; this.put(`k/${id}/i/${shortId()}`, { t: v, done: false, o: (c.items[c.items.length - 1]?.o ?? 0) + 1 }); refresh(); };
    const refresh = () => {
      const k = this.state.card(id); if (!k) { s.close(); return; }
      const w = this.order.find((i) => i !== this.room.id && this.state.presence(i)?.writes === id), lock = !!w && this.writes !== id;
      setText(busy, lock ? `${this.people.get(w!)?.name} schreibt gerade. Gleich bist du dran.` : ''); area.readOnly = lock;
      if (!wait.has('t') && area.value !== k.text) { const p = area.selectionStart; area.value = k.text; if (document.activeElement === area && p != null) area.setSelectionRange(p, p); }
      if (k.art !== 'liste') return;
      for (const [i, el] of fields) if (!k.items.some((x) => x.id === i)) { el.remove(); fields.delete(i); }
      for (const i of k.items) {
        let el = fields.get(i.id); if (!el) { el = row(i); fields.set(i.id, el); items.append(el); }
        const [box, tx] = [el.querySelector<HTMLInputElement>('[type=checkbox]')!, el.querySelector<HTMLInputElement>('[type=text]')!];
        box.checked = i.done; tx.readOnly = lock; if (!wait.has('i' + i.id) && tx.value !== i.t) tx.value = i.t;
      }
    };
    const s = sheet(this.el, k0.art === 'liste' ? 'Liste in der Hand' : 'Zettel in der Hand', [area, ...(k0.art === 'liste' ? [items, h('div', { class: 'posten-zeile neu-zeile' }, add, button('Dazu', more, 'knopf papier'))] : []), busy,
      h('footer', {}, button('Vom Tisch nehmen', () => { flush(); s.close(); this.put(`k/${id}/w`, true); this.note('genommen', 'Zettel vom Tisch genommen.', [['Zurücklegen', () => { this.put(`k/${id}/w`, false); this.unnote('genommen'); }]], 8000); }, 'knopf leise'))],
      { cls: 'zettel-hand', close: 'Zurück auf den Tisch', onClose: () => { flush(); clearTimeout(idle); this.open_ = null; if (this.writes === id) { this.writes = ''; this.publish(); } } });
    s.el.dataset.papier = k0.paper; this.open_ = { id, refresh, close: s.close }; refresh();
    if (!k0.text) area.focus();
  }

  /* ---------- Gesprächsfaden ---------- */
  private renderKnots(): void {
    const l = this.state.knots();
    for (const [id, el] of this.knots) if (!l.some((k) => k.id === id)) { el.remove(); this.knots.delete(id); }
    l.forEach((k, i) => {
      let el = this.knots.get(k.id);
      if (!el) { el = h('button', { type: 'button', class: 'knoten neu', 'data-art': k.art, on: { click: () => this.knotSheet(k.id) } }); el.append(knotSvg(k.art), h('span', { class: 'fahne' })); settleIn(el); this.knots.set(k.id, el); }
      if (this.knotsEl.children[i] !== el) this.knotsEl.insertBefore(el, this.knotsEl.children[i] ?? null);
      const t = `${KIND[k.art]}${k.t ? ': ' + k.t : ''}`; setText(el.querySelector('.fahne')!, t); el.setAttribute('aria-label', `${t}, ${this.tier(k).text}`);
    });
    this.rolle.classList.toggle('voll', l.length > 0);
  }
  /** Knoten liegen der Reihe nach auf dem Faden, aber nur dort, wo niemand sitzt. Ist kein Platz mehr, bleiben die neuesten; alle stehen in der Liste an der Spule. */
  private placeKnots(plan: Plan, u0: number, lang: number, sp: P2): number[] {
    const l = this.state.knots(), je = umfang(plan.bahn) / plan.bahn.length, frei = freieStellen(plan, 19, [sp], u0).filter((u) => ((u - u0) % 1 + 1) % 1 < lang - 0.02), schritt = Math.max(46 / je, Math.min(120 / je, frei.length / (l.length + 1))), passt = Math.floor(Math.max(0, frei.length - 1) / schritt), ab = Math.max(0, l.length - passt), fest: number[] = [];
    l.forEach((k, i) => { const el = this.knots.get(k.id); if (!el) return; const u = frei[Math.round((i - ab + 0.7) * schritt)]; el.hidden = i < ab || u === undefined; if (el.hidden || u === undefined) return; const s = stelle(plan.bahn, u); fest.push(u); el.dataset.u = String(u); el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`; });
    return fest;
  }
  /** Fähnchen bleiben offen, wo daneben wirklich nichts ist; sonst zeigen sie sich beim Darüberfahren */
  private placeTags(plan: Plan): void {
    const da: Feld[] = [...plan.plaetze.map(kachel), ...[...this.papers.values()].filter((c) => !c.el.hidden).map((c) => ({ x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h }))]; if (this.center.childElementCount) da.push({ x: plan.mitte.x + plan.mitte.w * 0.15, y: plan.mitte.y, w: plan.mitte.w * 0.7, h: plan.mitte.h });
    const l = [...this.knots.values()].filter((e) => !e.hidden).map((el) => { const u = Number(el.dataset.u), s = stelle(plan.bahn, u), t = el.querySelector<HTMLElement>('.fahne')!; return { el, s, w: t.offsetWidth, h: t.offsetHeight }; });
    for (const { s } of l) da.push({ x: s.x - 17, y: s.y - 17, w: 34, h: 34 }); const sp = this.rolle.style.transform.match(/-?[\d.]+/g); if (sp && !this.rolle.hidden) da.push({ x: Number(sp[0]), y: Number(sp[1]), w: 44, h: 48 });
    for (const { el, s, w, h: hh } of l) {
      const f = (v: number): Feld => { const dx = s.nx * v, dy = s.ny * v, g = Math.abs(dx) * w / 2 + Math.abs(dy) * hh / 2 + 18; return { x: s.x + dx * g - w / 2, y: s.y + dy * g - hh / 2, w, h: hh }; };
      const drin = (q: Feld) => q.x > 4 && q.y > 4 && q.x + q.w < plan.W - 4 && q.y + q.h < plan.H - 4, gut = [f(-1), f(1)].find((q) => drin(q) && !da.some((x) => stossen(q, x, 4)) && !plan.bahn.some((b) => b.x > q.x - 4 && b.x < q.x + q.w + 4 && b.y > q.y - 4 && b.y < q.y + q.h + 4));
      let q = gut ?? [f(-1), f(1)].find(drin) ?? f(-1); q = { ...q, x: clamp(q.x, 4, Math.max(4, plan.W - q.w - 4)), y: clamp(q.y, 4, Math.max(4, plan.H - q.h - 4)) }; if (gut) da.push(gut);
      el.classList.toggle('offen', !!gut); el.style.setProperty('--fx', (q.x - s.x + 22).toFixed(1) + 'px'); el.style.setProperty('--fy', (q.y - s.y + 22).toFixed(1) + 'px');
    }
  }
  /** Wer hat ihn geknüpft? Der Name kommt aus der Gästeliste, der Absender aus der gesicherten Leitung, nie aus dem Text der Nachricht. */
  private tier(k: Knot & { id: string }): { name: string; text: string } {
    const o = this.state.knotOrigin(k.id), nenn = (id: string) => id === this.room.id ? this.room.name : this.room.people.find((p) => p.id === id)?.name ?? this.met.get(id), sicher = nenn(o.by), via = o.via ? nenn(o.via) ?? 'jemand' : '', wer = via ? `${sicher ?? (k.name || 'Unbekannt')} (laut ${via})` : sicher ?? (k.name || 'Unbekannt');
    return { name: wer, text: `geknüpft von ${wer}` + (o.edited ? `, geändert von ${nenn(o.edited) ?? 'jemand anderem'}` : '') };
  }
  /** Der Gesprächsfaden zum Nachlesen */
  private threadSheet(): void {
    const l = this.state.knots(), s = sheet(this.el, 'Gesprächsfaden', [l.length ? h('div', { class: 'am-schnuerchen' }, ...l.map((k) => h('button', { type: 'button', class: 'knupf', on: { click: () => { s.close(); this.knotSheet(k.id); } } }, knotSvg(k.art), h('span', {}, h('b', {}, k.t || KIND[k.art]), h('small', {}, `${KIND[k.art]}, ${this.tier(k).text}`))))) : h('p', {}, 'Noch kein Knoten. Knüpf einen, wenn ihr etwas entscheidet, jemand etwas übernimmt oder eine Frage offen bleibt.'), this.room.phase === 'seated' ? h('footer', {}, button('Knoten knüpfen', () => { s.close(); this.tie(); }, 'knopf dunkel')) : null], { cls: 'schmal' });
  }
  private tie(): void {
    const input = h('input', { type: 'text', maxLength: LIMITS.knot, placeholder: 'Worum geht es? (kann leer bleiben)', 'aria-label': 'Worum geht es?' });
    const go = (art: KnotKind) => { s.close(); this.put('n/' + shortId(), { art, t: input.value.trim(), by: this.room.id, name: this.room.name, at: this.room.now() } satisfies Knot); this.say(KIND[art] + ' im Faden festgehalten.'); };
    const kind = (art: KnotKind, t: string) => { const b = h('button', { type: 'button', class: 'knupf', on: { click: () => go(art) } }, h('span', {}, h('b', {}, KIND[art]), h('small', {}, t))); b.prepend(knotSvg(art)); return b; };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go('entscheidung'); } });
    const s = sheet(this.el, 'Einen Knoten knüpfen', [input, h('div', { class: 'knupfe' }, kind('entscheidung', 'So machen wir es'), kind('aufgabe', 'Das muss jemand tun'), kind('frage', 'Noch offen')), h('p', { class: 'klein' }, 'Nichts wird aufgenommen. Nur was du hier knüpfst, bleibt vom Gespräch.')], { cls: 'schmal' });
    const da = this.state.knots().length; if (da) s.el.append(h('footer', {}, button(da === 1 ? 'Den bisherigen Knoten ansehen' : `Alle ${da} Knoten ansehen`, () => { s.close(); this.threadSheet(); }, 'knopf papier')));
    input.focus();
  }
  private knotSheet(id: string): void {
    const k = this.state.knots().find((x) => x.id === id); if (!k) return;
    const input = h('textarea', { rows: 3, maxLength: LIMITS.knot, 'aria-label': 'Text am Knoten', value: k.t });
    const s = sheet(this.el, KIND[k.art], [input, h('p', { class: 'klein' }, (([a, ...b]) => a!.toUpperCase() + b.join(''))([...this.tier(k).text])), h('footer', {}, button('Knoten lösen', () => { s.close(); this.put('n/' + id, null); this.note('geloest', 'Knoten gelöst.', [['Wieder knüpfen', () => { this.put('n/' + id, strip(k)); this.unnote('geloest'); }]], 8000); }, 'knopf leise'), button('Übernehmen', () => { this.put('n/' + id, { ...strip(k), t: input.value.trim() }); s.close(); }, 'knopf dunkel'))], { cls: 'schmal' });
  }

  /* ---------- Leiste, Mitte, Meldungen ---------- */
  private bars = new Map<string, HTMLButtonElement>();
  private tool(id: string, label: string, sub: string, run: () => void, pressed?: boolean): HTMLButtonElement {
    let b = this.bars.get(id);
    if (!b) { b = h('button', { type: 'button', class: 'werkzeug', 'data-t': id }, zeichen(id), h('b', {}), h('small', {})); this.bars.set(id, b); }
    b.onclick = run; setText(b.children[1]!, label); setText(b.lastElementChild!, sub);
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed)); return b;
  }
  private renderBar(hands: string[]): void {
    const kids: HTMLElement[] = [];
    if (this.up) kids.push(h('p', { class: 'satz' }, 'Du bist aufgestanden. Mikro und Kamera sind aus.'), button('Wieder hinsetzen', () => void this.sitDown(), 'knopf dunkel'));
    else if (this.whisper) kids.push(h('p', { class: 'satz' }, h('b', {}, `Du flüsterst mit ${this.people.get(this.whisper)?.name ?? '…'}.`), ' Die anderen hören nichts.'), button(this.holding ? 'Loslassen: wieder laut' : 'Wieder laut', () => this.endWhisper(), 'knopf dunkel'));
    else {
      const micOn = this.mic && !!this.dev.mic, camOn = this.cam && !!this.dev.cam;
      kids.push(this.tool('mikro', 'Mikro', micOn ? 'an' : 'aus', () => void this.toggleMic(), micOn), this.tool('kamera', 'Kamera', camOn ? 'an' : 'aus', () => void this.toggleCam(), camOn),
        ...(this.room.phase === 'seated' ? [this.tool('legen', 'Hinlegen', 'auf den Tisch', () => void this.lay()), this.tool('knoten', 'Knoten', 'festhalten', () => this.tie())] : []));
      const i = hands.indexOf(this.room.id);
      if (this.order.length > 1) kids.push(this.tool('melden', 'Melden', i === 0 ? 'du bist dran' : i > 0 ? `${i + 1}. in der Reihe` : 'der Reihe nach', () => { this.hand = this.hand ? 0 : Math.round(this.room.now()); this.ownTalk = 0; this.publish(); }, i >= 0));
      if (this.room.phase === 'seated') kids.push(this.tool('auf', 'Aufstehen', 'kurze Pause', () => this.standUp()));
    }
    if (kids.length !== this.bar.children.length || kids.some((k, i) => this.bar.children[i] !== k)) {
      const f = document.activeElement; this.bar.replaceChildren(...kids); if (f instanceof HTMLElement && this.bar.contains(f)) f.focus();
    }
    this.bar.classList.toggle('mit-satz', this.up || !!this.whisper);
  }
  private async toggleMic(): Promise<void> { if (!this.dev.mic) { this.mic = true; await this.dev.take(true, false); } else this.mic = !this.mic; this.unnote('unterbrochen'); this.voice(); this.publish(); this.say(this.mic && this.dev.mic ? 'Mikro an' : 'Mikro aus'); }
  /* Kamera aus heißt: Gerät freigeben, Lampe aus */
  private async toggleCam(): Promise<void> { if (this.dev.cam) { this.cam = false; this.dev.drop('cam'); } else { this.cam = true; await this.dev.take(false, true); } this.publish(); this.say(this.cam && this.dev.cam ? 'Kamera an' : 'Kamera aus'); }
  private standUp(): void { if (this.whisper) this.endWhisper(); this.up = true; this.hand = 0; this.voice(); this.dev.unshare(); this.dev.drop('mic'); this.dev.drop('cam'); this.publish(); this.say('Du bist aufgestanden. Mikro und Kamera sind aus.'); }
  private async sitDown(): Promise<void> { this.up = false; this.publish(); await this.dev.take(true, this.cam); this.voice(); this.publish(); }

  private renderCenter(others: number): void {
    const weg = this.room.relayState.end === 'no_room';
    const want = this.door ? weg ? 'niemand' : this.room.phase === 'waiting' ? 'tuer' : 'weg' : this.room.phase !== 'seated' ? weg ? 'niemand' : 'weg' : others || this.calls.length || this.state.cards().length || this.sharer() || this.up ? '' : 'allein';
    if (this.center.dataset.was === want) return; this.center.dataset.was = want;
    if (want === 'allein') this.center.replaceChildren(h('p', { class: 'gross' }, 'Der Tisch ist gedeckt.'), h('p', {}, 'Noch sitzt du allein hier.'), ...(this.o.invite ? [button('Jemanden einladen', () => this.o.invite!(), 'knopf dunkel')] : []));
    else if (want === 'tuer') this.center.replaceChildren(h('p', { class: 'gross' }, 'Du stehst vor der Tür.'), h('p', {}, 'Du hast angeklopft. Gleich lässt dich jemand herein. Bis dahin sieht und hört dich niemand.'));
    else if (want === 'niemand') this.center.replaceChildren(h('p', { class: 'gross' }, 'Hier sitzt gerade niemand.'), h('p', {}, 'Lass die Seite offen. Sobald jemand am Tisch ist, klopft Unyo für dich an.'));
    else this.center.replaceChildren(...(want === 'weg' ? [h('p', {}, 'Einen Moment …')] : []));
  }
  private tipDone(): void { if (!this.hint) return; this.hint = false; remember('ordo-tisch-tipp'); this.draw(); }

  /** Mikrofon, Kamera, Lautsprecher wählen */
  private async devices(): Promise<void> {
    const rows = await deviceRows(this.dev, (id) => void this.sound.output(id)); if (this.dead) return;
    sheet(this.el, 'Geräte', rows, { cls: 'schmal', close: 'Fertig' });
  }
  private heard = new Set<string>();
  private showKnocks(): void {
    if (this.room.knocks.some((k) => !this.heard.has(k.id))) chime('klopf'); this.heard = new Set(this.room.knocks.map((k) => k.id));
    for (const k of this.notes.keys()) if (k.startsWith('klopf:') && !this.room.knocks.some((x) => 'klopf:' + x.id === k)) this.unnote(k);
    for (const k of this.room.knocks) { this.unnote('klopf:' + k.id); this.note('klopf:' + k.id, h('span', {}, h('b', {}, k.name), ' möchte sich dazusetzen.', h('small', {}, 'Gast über deinen Link. Den Namen hat die Person selbst gewählt.')), [['Hereinlassen', () => { this.room.admit(k.id); if (this.room.knocks.some((x) => x.id === k.id)) this.note('voll', 'Am Tisch sind alle sechs Plätze besetzt.', [], 6000); }], ['Ablehnen', () => this.room.deny(k.id)]]); this.say(k.name + ' möchte sich dazusetzen.'); }
  }
  /** Zettelchen oben: sagt, was los ist, und was man tun kann */
  note(id: string, text: string | Node, acts: [string, () => void][], ms = 0): void {
    this.unnote(id);
    const el = h('div', { class: 'meldung neu', role: id.startsWith('klopf') ? 'alert' : 'status' }, h('span', { class: 'meldung-text' }, text), ...acts.map(([l, f], i) => button(l, f, i ? 'knopf leise' : 'knopf dunkel')));
    this.slips.append(el); settleIn(el); this.notes.set(id, el); if (ms) setTimeout(() => { if (this.notes.get(id) === el) this.unnote(id); }, ms);
  }
  unnote(id: string): void { this.notes.get(id)?.remove(); this.notes.delete(id); }
  private once(id: string, on: boolean, text: string, acts: [string, () => void][] = []): void { if (on && !this.notes.has(id)) this.note(id, text, acts); else if (!on) this.unnote(id); }
  private relayT: ReturnType<typeof setTimeout> | undefined; private relayLost = false;
  private renderNotes(others: number): void {
    this.once('tipp', this.hint && others > 1 && !this.whisper && !this.up && !this.sharer() && !this.state.cards().length, 'Halte jemanden gedrückt, um zu flüstern. Zieh dich zu jemandem hin, dann hört ihr euch lauter.', [['Verstanden', () => this.tipDone()]]);
    const lost = this.room.relayState.link === 'lost' && this.room.relayState.end !== 'no_room';
    if (lost && !this.relayT && !this.relayLost) this.relayT = setTimeout(() => { this.relayT = undefined; this.relayLost = this.room.relayState.link === 'lost'; this.draw(); }, 3000);
    if (!lost) { clearTimeout(this.relayT); this.relayT = undefined; this.relayLost = false; }
    const live = this.order.some((i) => ['da', 'schwach'].includes(this.people.get(i)?.link ?? '') && i !== this.room.id);
    this.once('netz', this.relayLost, live ? 'Das Gespräch läuft weiter, aber gerade kann niemand dazukommen. Unyo verbindet neu.' : 'Keine Verbindung. Unyo versucht es weiter.');
    this.once('ton', this.blocked, 'Dein Browser hält den Ton noch zurück.', [['Ton einschalten', () => this.sound.unlock()]]);
    const mt = this.dev.micTrouble, ct = this.dev.camTrouble;
    this.once('mikro', !!mt && !this.up, `Dein Mikrofon ${mt ? TROUBLE[mt] : ''}. Du hörst alle, sie hören dich nicht.${mt === 'verweigert' ? ' Erlaube es links neben der Adresse.' : ''}`, [['Noch einmal', () => { this.unnote('mikro'); this.dev.micTrouble = null; void this.toggleMic(); }], ['Nur zuhören', () => { this.dev.micTrouble = null; this.draw(); }]]);
    this.once('kamera', !!ct && !mt && !this.up, `Deine Kamera ${ct ? TROUBLE[ct] : ''}. Du sitzt ohne Bild am Tisch.`, [['Ist gut', () => { this.dev.camTrouble = null; this.cam = false; this.draw(); }]]);
  }

  /* ---------- Ende ---------- */
  leave(): void { this.room.leave(); }
  private finish(reason: EndReason): void {
    if (this.dead) return; this.dead = true;
    clearInterval(this.poll); clearTimeout(this.relayT); this.ro.disconnect(); this.thread.stop();
    removeEventListener('blur', this.lostFocus); document.removeEventListener('visibilitychange', this.visible);
    this.dev.close(); this.sound.close(); void this.wake?.release().catch(() => {});
    for (const v of this.el.querySelectorAll('video')) v.srcObject = null;
    for (const d of this.el.querySelectorAll('dialog')) d.close();
    this.el.remove();
    this.o.onEnd({ reason, knots: this.state.knots().map((k) => ({ ...k, name: this.tier(k).name })), cards: this.state.cards(), mine: this.mine, people: this.seatedNames, started: this.started });
  }
}

/* ---------- Helfer ---------- */
export const choice = (label: string, sub: string, run: () => void): HTMLButtonElement => h('button', { type: 'button', class: 'zeile', on: { click: run } }, h('b', {}, label), sub ? h('small', {}, sub) : null);
/** Winkel auf −π … π */
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const strip = (k: Knot & { id: string }): Knot => ({ art: k.art, t: k.t, by: k.by, name: k.name, at: k.at });
export function show(v: HTMLVideoElement, t: MediaStreamTrack | null): void {
  const cur = v.srcObject instanceof MediaStream ? v.srcObject.getVideoTracks()[0] : undefined;
  if (cur === (t ?? undefined)) return;
  v.srcObject = t ? new MediaStream([t]) : null; if (t) void v.play().catch(() => {});
}
export function knotSvg(k: KnotKind): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), a = document.createElementNS(NS, 'path'), b = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 28 28'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'knoten-bild'); a.setAttribute('class', 'rand'); for (const p of [a, b]) p.setAttribute('d', KNOT[k]); s.append(a, b); return s;
}
const settleIn = (el: HTMLElement): void => { requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('neu'))); };
const put = (c: Paper, held: boolean, tilt = 0): void => { c.el.style.transform = `translate(${(c.x - c.w / 2).toFixed(1)}px, ${(c.y - c.h / 2).toFixed(1)}px)${held ? ` rotate(${tilt.toFixed(1)}deg)` : ''}`; };
/** zwei Zettel entlang der kürzeren Seite trennen; share = Anteil, den a übernimmt */
function apart(a: Paper, b: Paper, share: number): void {
  const m = share === 0 ? 1 : share, ox = (a.w + b.w) / 2 + 8 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 8 - Math.abs(a.y - b.y); if (ox <= 0 || oy <= 0) return;
  if (ox < oy) { const d = (a.x >= b.x ? 1 : -1) * ox; a.x += d * m; b.x -= d * (1 - m); } else { const d = (a.y >= b.y ? 1 : -1) * oy; a.y += d * m; b.y -= d * (1 - m); }
}
function beside(d: HTMLElement, p: { x: number; y: number; size: number }, field: HTMLElement): void {
  const legen = () => besideNow(d, p, field), neu = () => setTimeout(legen, 60); legen(); // dreht jemand das Gerät, wandert das Blatt mit
  addEventListener('resize', neu); d.addEventListener('close', () => removeEventListener('resize', neu));
}
function besideNow(d: HTMLElement, p: { x: number; y: number; size: number }, field: HTMLElement): void {
  if (innerWidth < 640) { Object.assign(d.style, { margin: '', left: '', top: '' }); return; }
  const r = field.getBoundingClientRect(), w = d.offsetWidth, hh = d.offsetHeight;
  const right = r.left + p.x + p.size / 2 + 14, x = right + w < innerWidth - 12 ? right : r.left + p.x - p.size / 2 - 14 - w;
  Object.assign(d.style, { margin: '0', left: clamp(x, 12, innerWidth - w - 12) + 'px', top: clamp(r.top + p.y - hh / 2, 12, innerHeight - hh - 12) + 'px' });
}
function remembered(k: string): boolean { try { return localStorage.getItem(k) === '1'; } catch { return false; } }
function remember(k: string): void { try { localStorage.setItem(k, '1'); } catch { /* dann eben beim nächsten Mal wieder */ } }
