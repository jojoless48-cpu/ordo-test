/* Vermittler: bringt versiegelte Signale von Gerät zu Gerät, solange noch keine direkte Verbindung steht.
   Die Schnittstelle ist absichtlich klein, damit später auch andere Vermittler möglich sind. */
import type { Card } from './call-crypto.js';

export type RelayRole = 'host' | 'seated' | 'waiting';
export type RelayEnd = 'no_room' | 'no_session' | 'full' | 'removed' | 'replaced' | 'expired' | 'busy' | 'bad_proof' | 'limit';
export interface RelayState {
  link: 'connecting' | 'open' | 'lost' | 'closed';
  role: RelayRole | null;
  here: Card[];           // wer gerade am Tisch erreichbar ist (Wartende sehen nur den Gastgeber)
  waiting: Card[];        // nur für den Gastgeber
  ice: RTCIceServer[];    // erst am Tisch, nicht schon im Warteraum
  skew: number;           // Server-Uhr minus Geräte-Uhr
  end?: RelayEnd;
}
export interface Relay {
  join(): void;
  /** false = gerade keine Verbindung; der Aufrufer versucht es später wieder */
  send(to: string, ct: string): boolean;
  /** nur Gastgeber */
  admit(id: string): void;
  remove(id: string): void;
  /** frische TURN-Zugänge */
  refreshIce(): void;
  onMessage: ((from: string, ct: string) => void) | null;
  onState: ((s: RelayState) => void) | null;
  close(): void;
}

export interface WsRelayOptions { base: string; room: string; proof: string; me: Card; seat: string; /** gesetzt = Gastgeber mit Konto */ token?: () => string; /** eigener Weg zur Leitung (andere Vermittler) */ dial?: () => Promise<WebSocket> }
const FINAL: RelayEnd[] = ['no_session', 'full', 'removed', 'replaced', 'expired', 'bad_proof', 'limit'];

export class WsRelay implements Relay {
  onMessage: Relay['onMessage'] = null;
  onState: Relay['onState'] = null;
  private ws: WebSocket | null = null;
  private st: RelayState = { link: 'connecting', role: null, here: [], waiting: [], ice: [], skew: 0 };
  private tries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private beat: ReturnType<typeof setInterval> | undefined;
  private lastHeard = 0;
  private done = false; private round = 0;
  private wake = () => { if (this.done) return; if (this.ws?.readyState === 1) this.ping(); else { this.tries = 0; this.connect(); } };
  /** Netz gewechselt: die alte Leitung ist fast sicher tot, nicht erst auf das Zeitlimit warten */
  private switched = () => { if (!this.done) { this.tries = 0; this.connect(); } };
  private visible = () => { if (document.visibilityState === 'visible') this.wake(); };

  constructor(private o: WsRelayOptions) {}

  join(): void {
    addEventListener('online', this.switched); document.addEventListener('visibilitychange', this.visible);
    this.connect();
    this.beat = setInterval(() => this.ping(), 10_000);
  }
  private ping(): void {
    if (this.ws?.readyState !== 1) return;
    if (Date.now() - this.lastHeard > 25_000) { this.connect(); return; }
    this.raw({ t: 'ping' });
  }
  private raw(m: unknown): boolean { if (this.ws?.readyState !== 1) return false; this.ws.send(JSON.stringify(m)); return true; }
  private set(p: Partial<RelayState>): void { this.st = { ...this.st, ...p }; this.onState?.(this.st); }

  private connect(): void {
    if (this.done) return;
    clearTimeout(this.timer);
    const old = this.ws; this.ws = null;
    if (old) { old.onclose = old.onmessage = old.onopen = null; try { old.close(); } catch { /* schon zu */ } }
    const n = ++this.round, own = this.o.dial;
    if (!own) { let ws: WebSocket; try { ws = new WebSocket(this.o.base.replace(/^http/, 'ws') + '/tisch/ws'); } catch { this.retry(); return; } this.use(ws); return; }
    own().then((ws) => { if (this.done || n !== this.round) { try { ws.close(); } catch { /* schon zu */ } return; } this.use(ws); }, () => { if (!this.done && n === this.round) this.retry(); });
  }
  private use(ws: WebSocket): void {
    this.ws = ws;
    const slow = setTimeout(() => { if (ws.readyState === 0 && this.ws === ws) this.connect(); }, 8000);
    ws.onopen = () => {
      clearTimeout(slow); this.lastHeard = Date.now();
      const { room, proof, me, seat, token } = this.o;
      this.raw({ t: token ? 'open' : 'join', room, proof, id: me.id, pub: me.pub, seat, ...(token?.() ? { token: token() } : {}) });
    };
    ws.onmessage = (e) => { this.lastHeard = Date.now(); let m: Record<string, unknown>; try { m = JSON.parse(String(e.data)); } catch { return; } if (m && typeof m === 'object') this.take(m); };
    ws.onclose = () => { clearTimeout(slow); if (this.ws === ws) { this.ws = null; this.retry(); } };
  }
  private retry(): void {
    if (this.done) return;
    this.set({ link: 'lost' });
    const wait = Math.min(8000, 400 * 2 ** Math.min(this.tries++, 5)) * (0.7 + Math.random() * 0.6);
    this.timer = setTimeout(() => this.connect(), wait);
  }
  private take(m: Record<string, unknown>): void {
    switch (m.t) {
      case 'ok': this.tries = 0; this.set({ link: 'open', role: m.role as RelayRole, skew: Number(m.now) - Date.now(), end: undefined }); break;
      case 'here': this.set({ here: m.here as Card[], waiting: (m.waiting as Card[] | undefined) ?? [], role: m.role as RelayRole }); break;
      case 'ice': this.set({ ice: m.servers as RTCIceServer[] }); break;
      case 'msg': this.onMessage?.(String(m.from), String(m.ct)); break;
      case 'err': {
        const code = m.code as RelayEnd;
        if (FINAL.includes(code)) { this.stop(); this.set({ link: 'closed', end: code, here: [], waiting: [] }); }
        else { this.set({ end: code }); this.tries = Math.max(this.tries, 3); } // kein Tisch da / zu viel los: ruhig weiter versuchen
        break;
      }
    }
  }
  send(to: string, ct: string): boolean { return this.raw({ t: 'msg', to, ct }); }
  admit(id: string): void { this.raw({ t: 'admit', id }); }
  remove(id: string): void { this.raw({ t: 'remove', id }); }
  refreshIce(): void { this.raw({ t: 'ice' }); }
  private stop(): void {
    this.done = true; clearTimeout(this.timer); clearInterval(this.beat);
    removeEventListener('online', this.switched); document.removeEventListener('visibilitychange', this.visible);
    const ws = this.ws; this.ws = null;
    if (ws) { ws.onclose = ws.onmessage = ws.onopen = null; try { ws.close(); } catch { /* schon zu */ } }
  }
  close(): void { if (this.done) return; this.raw({ t: 'leave' }); this.stop(); this.st = { ...this.st, link: 'closed' }; }
}
