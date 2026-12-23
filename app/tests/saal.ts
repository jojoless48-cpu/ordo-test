/* Nur für Prüfungen: derselbe Tisch, aber mit erfundenen Leuten und einem Vermittler, der nichts vermittelt.
   So lässt sich die Darstellung mit bis zu 100 Personen ansehen und messen. Verbindungen gibt es hier keine; ORDO Meet lässt höchstens 6 herein. */
import '../web/src/design/tokens.css';
import '../web/src/call/call.css';
import { newIdentity, newTable, type Relay, type RelayState } from '../client/src/call.js';
import { Tisch } from '../web/src/call/tisch.js';
const NAMEN = ['Ada', 'Ben', 'Cem', 'Dana', 'Emil', 'Fee', 'Gül', 'Hana', 'Ivo', 'Johanna', 'Kai', 'Lea', 'Mehmet', 'Nils', 'Olga', 'Paul', 'Katharina', 'Rosa', 'Sami', 'Theo'];
(window as unknown as Record<string, unknown>).saal = async (n: number) => {
  document.querySelector('.ordo-anruf')?.remove(); const root = document.createElement('div'); root.className = 'ordo-anruf'; document.body.append(root);
  const t = await newTable(), leute = [{ id: t.me.id, pub: t.me.pub, name: 'Ada' }, ...await Promise.all(Array.from({ length: n - 1 }, async (_, i) => { const x = await newIdentity(); return { id: x.id, pub: x.pub, name: NAMEN[(i + 1) % NAMEN.length]! + (i + 1 >= NAMEN.length ? ' ' + (i + 1) : '') }; }))];
  const st: RelayState = { link: 'open', role: 'host', here: leute, waiting: [], ice: [], skew: 0 };
  const relay: Relay = { onMessage: null, onState: null, join() { this.onState?.(st); }, send: () => true, admit() {}, remove() {}, refreshIce() {}, close() {} };
  const tisch = new Tisch({ root, room: { name: 'Ada', secret: t.secret, keys: t.keys, me: t.me, seat: t.seat, host: true, relay, people: leute, version: 1 }, onEnd() {} });
  const w = tisch as unknown as { people: Map<string, { id: string; link: string; me: boolean; talkUntil: number }>; state: { merge(f: string, e: unknown): void }; zuletzt: Map<string, number>; redner: string; draw(): void };
  await tisch.sit(true, false); await new Promise((r) => setTimeout(r, 50));
  leute.slice(1).forEach((p) => { w.people.get(p.id)!.link = 'da'; w.state.merge(p.id, [['d/' + p.id, { mic: true, cam: false, away: false, whisper: false, screen: false, hand: 0, writes: '' }, 1, p.id]]); }); w.draw();
  /* jemand aus den Rängen ergreift das Wort */
  (window as unknown as Record<string, unknown>).spricht = (i: number) => { const id = leute[i]!.id; w.people.get(id)!.talkUntil = Date.now() + 60_000; w.zuletzt.set(id, Date.now()); w.redner = id; w.draw(); };
};
