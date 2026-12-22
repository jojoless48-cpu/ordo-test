/* Räume für Anrufe „Am Tisch“ auf Base44: reines Relais für versiegelte Signale, dasselbe Protokoll wie app/server/src/rooms.ts.
   Ein Actor je Tisch. Er kennt: zufällige Kennungen, Prüfsummen von Beitritts-Nachweis und Platzgeheimnis, wer gerade verbunden ist.
   Er kennt NICHT: Raumschlüssel, Namen, Verbindungsdaten, Ton, Bild, Zettel. Gespeichert wird nur die Sitzordnung, und nur solange der Tisch steht. */
import { Actor } from 'base44:runtime/actors';
import { secrets } from 'base44:runtime';

const L = { seats: 6, waiting: 8, message: 64 * 1024, burst: 240, perSecond: 60, lifetime: 12 * 3600_000, emptyFor: 3 * 60_000, awayFor: 5 * 60_000, sockets: 40 };
const ID = /^[A-Za-z0-9_-]{22}$/, KEY = /^[A-Za-z0-9_-]{43}$/, PUB = /^[A-Za-z0-9_-]{87}$/, CT = /^[A-Za-z0-9_-]{40,65536}$/;
const STUN = ['stun:stun.cloudflare.com:3478', 'stun:stun.nextcloud.com:443'];
const is = (re, v) => typeof v === 'string' && re.test(v);
const hash = async (s) => { const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); let o = ''; for (const x of b) o += x.toString(16).padStart(2, '0'); return o; };
const same = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export default class Tisch extends Actor {
  room = null;            // { proof, host, born }
  people = new Map();     // Kennung -> { id, pub, seat, seated, conn, since }
  who = new Map();        // Verbindung -> Kennung
  budget = new Map();
  turn = null;

  async handleStart() {
    const s = await this.storage.get('tisch');
    if (!s) return;
    this.room = s.room; this.people = new Map(s.people);
    const live = new Set(this.getConnections().map((c) => c.id));
    for (const g of this.people.values()) if (g.conn && !live.has(g.conn)) { g.conn = null; g.since = Date.now(); }
    for (const g of this.people.values()) if (g.conn) this.who.set(g.conn, g.id);
  }
  save() { return this.room ? this.storage.put('tisch', { room: this.room, people: [...this.people.entries()] }) : this.storage.delete('tisch'); }
  link(id) { return id ? this.getConnections().find((c) => c.id === id) ?? null : null; }
  say(conn, m) { try { conn?.send(m); } catch { /* gerade weg */ } }
  /** Fehler melden; das Gerät schließt daraufhin selbst */
  bye(conn, code) { this.say(conn, { t: 'err', code }); }
  async end(code) { for (const g of this.people.values()) this.bye(this.link(g.conn), code); this.room = null; this.people.clear(); this.who.clear(); await this.save(); await this.cancelSchedule('raeumen'); }

  handleConnect(conn) { if (this.getConnections().length > L.sockets) conn.reject(4001, 'busy'); }

  tell() {
    if (!this.room) return;
    const card = (g) => ({ id: g.id, pub: g.pub }), on = [...this.people.values()].filter((g) => this.link(g.conn));
    const here = on.filter((g) => g.seated).map(card), waiting = on.filter((g) => !g.seated).map(card), host = here.filter((g) => g.id === this.room.host);
    for (const g of on) this.say(this.link(g.conn), g.id === this.room.host ? { t: 'here', role: 'host', here, waiting } : g.seated ? { t: 'here', role: 'seated', here } : { t: 'here', role: 'waiting', here: host });
  }
  /** STUN immer; TURN nur, wenn Cloudflare-Zugangsdaten hinterlegt sind (TURN_KEY_ID, TURN_KEY_TOKEN) */
  async ice(conn) {
    let servers = [{ urls: STUN }];
    try {
      const id = secrets.get('TURN_KEY_ID'), token = secrets.get('TURN_KEY_TOKEN');
      if (id && token) {
        if (!this.turn || this.turn.until < Date.now()) {
          const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 7200 }), signal: AbortSignal.timeout(4000) });
          const j = r.ok ? await r.json() : null, l = j && (Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : null);
          if (l) this.turn = { until: Date.now() + 3600_000, servers: l.map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) })) };
        }
        if (this.turn) servers = this.turn.servers;
      }
    } catch { /* ohne TURN weiter: im selben Netz und an den meisten Anschlüssen reicht STUN */ }
    this.say(conn, { t: 'ice', servers });
  }

  async enter(conn, m) {
    if (!is(ID, m.room) || !is(KEY, m.proof) || !is(ID, m.id) || !is(PUB, m.pub) || !is(KEY, m.seat)) return this.bye(conn, 'bad_proof');
    const proof = await hash(m.proof), seat = await hash(m.seat), t = Date.now();
    if (this.room && t - this.room.born > L.lifetime) await this.end('expired');
    if (!this.room) {
      if (m.t !== 'open') return this.bye(conn, 'no_room');
      this.room = { proof, host: m.id, born: t };
    }
    if (!same(this.room.proof, proof)) return this.bye(conn, 'bad_proof');
    let g = this.people.get(m.id);
    if (g) {
      if (!same(g.seat, seat) || g.pub !== m.pub) return this.bye(conn, 'bad_proof');
      if (g.conn && g.conn !== conn.id) { const old = this.link(g.conn); this.who.delete(g.conn); g.conn = null; if (old) this.bye(old, 'replaced'); }
    } else {
      if (m.id === this.room.host && this.people.size) return this.bye(conn, 'bad_proof');
      const host = m.id === this.room.host && m.t === 'open';
      if (!host && [...this.people.values()].filter((x) => !x.seated).length >= L.waiting) return this.bye(conn, 'full');
      g = { id: m.id, pub: m.pub, seat, seated: host, conn: null, since: t };
      this.people.set(g.id, g);
    }
    g.conn = conn.id; g.since = t; this.who.set(conn.id, g.id);
    await this.save(); await this.cancelSchedule('raeumen');
    this.say(conn, { t: 'ok', role: g.id === this.room.host ? 'host' : g.seated ? 'seated' : 'waiting', now: Date.now() });
    this.tell();
    if (g.seated) await this.ice(conn);
  }

  async handleMessage(conn, m) {
    const t = Date.now(), b = this.budget.get(conn.id) ?? { n: L.burst, at: t };
    b.n = Math.min(L.burst, b.n + ((t - b.at) / 1000) * L.perSecond); b.at = t; this.budget.set(conn.id, b);
    if (b.n < 1) return; b.n--;
    if (typeof m !== 'object' || m === null) return;
    if (m.t === 'open' || m.t === 'join') { if (!this.who.has(conn.id)) await this.enter(conn, m); return; }
    const me = this.people.get(this.who.get(conn.id) ?? ''), r = this.room;
    if (!r || !me || me.conn !== conn.id) return;
    const host = me.id === r.host;
    if (m.t === 'ping') return this.say(conn, { t: 'pong', now: t });
    if (m.t === 'ice') { if (me.seated) await this.ice(conn); return; }
    if (m.t === 'msg') {
      const to = is(ID, m.to) ? this.people.get(m.to) : null;
      if (!to || to === me || !is(CT, m.ct) || !((me.seated && to.seated) || (host && !to.seated) || (!me.seated && to.id === r.host))) return;
      return this.say(this.link(to.conn), { t: 'msg', from: me.id, ct: m.ct });
    }
    if (m.t === 'admit') {
      const g = is(ID, m.id) ? this.people.get(m.id) : null; if (!host || !g || g.seated) return;
      if ([...this.people.values()].filter((x) => x.seated).length >= L.seats) {
        const gone = [...this.people.values()].find((x) => x.seated && !this.link(x.conn) && x.id !== r.host);
        if (!gone) return this.say(conn, { t: 'err', code: 'table_full' });
        this.people.delete(gone.id);
      }
      g.seated = true; await this.save(); this.tell(); const c = this.link(g.conn); if (c) await this.ice(c); return;
    }
    if (m.t === 'remove') {
      const g = is(ID, m.id) ? this.people.get(m.id) : null; if (!host || !g || g === me) return;
      this.people.delete(g.id); if (g.conn) this.who.delete(g.conn); this.bye(this.link(g.conn), 'removed'); await this.save(); this.tell(); return;
    }
    if (m.t === 'leave') {
      this.who.delete(conn.id); me.conn = null; me.since = t; if (!host) this.people.delete(me.id);
      await this.settle(); this.tell();
    }
  }
  async handleClose(conn) {
    this.budget.delete(conn.id);
    const g = this.people.get(this.who.get(conn.id) ?? ''); this.who.delete(conn.id);
    if (!g || g.conn !== conn.id) return;
    g.conn = null; g.since = Date.now(); if (!g.seated) this.people.delete(g.id);
    await this.settle(); this.tell();
  }
  /** Niemand mehr da: Tisch nach kurzer Zeit abräumen. Sonst später nach verlassenen Plätzen sehen. */
  async settle() { await this.save(); const any = [...this.people.values()].some((g) => this.link(g.conn)); await this.schedule('raeumen', Date.now() + (any ? L.awayFor : L.emptyFor)); }
  async handleWake(key) {
    if (key !== 'raeumen' || !this.room) return;
    const t = Date.now(), any = [...this.people.values()].some((g) => this.link(g.conn));
    if (!any || t - this.room.born > L.lifetime) return this.end('expired');
    let change = false; for (const g of [...this.people.values()]) if (!this.link(g.conn) && g.id !== this.room.host && t - g.since > L.awayFor - 5000) { this.people.delete(g.id); change = true; }
    if (change) { await this.save(); this.tell(); }
  }
}
