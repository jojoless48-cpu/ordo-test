/* Räume für Anrufe „Am Tisch“: reines Relais für versiegelte Signale.
   Der Server kennt: zufällige Raum-ID, zufällige Kennungen, wer den Raum mit Konto geöffnet hat, wer gerade verbunden ist.
   Er kennt NICHT: Raumschlüssel, Namen, Verbindungsdaten, Ton, Bild, Tischinhalte. Nichts davon wird gespeichert;
   alles lebt im Arbeitsspeicher und verschwindet mit dem Raum. */
import type { FastifyInstance } from 'fastify';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export interface RoomsOptions {
  /** Prüft ein Konto-Token; nur nötig, um einen Raum zu ÖFFNEN */
  session: (token: string) => Promise<{ userId: string } | null>;
  ice?: { stun?: string[]; turn?: string[]; turnSecret?: string; ttlSeconds?: number };
  now?: () => number;
  limits?: Partial<typeof LIMITS>;
}
export const LIMITS = { seats: 6, waiting: 8, rooms: 5000, roomsPerUser: 4, message: 64 * 1024, burst: 240, perSecond: 60, joinsPerMinute: 120, lifetime: 12 * 3600_000, emptyFor: 3 * 60_000, awayFor: 5 * 60_000, firstMessage: 6000 };

const ID = z.string().regex(/^[A-Za-z0-9_-]{22}$/), KEY = z.string().regex(/^[A-Za-z0-9_-]{43}$/), PUB = z.string().regex(/^[A-Za-z0-9_-]{87}$/);
const Hello = z.object({ t: z.enum(['open', 'join']), room: ID, proof: KEY, id: ID, pub: PUB, seat: KEY, token: z.string().max(200).optional() });
const Next = z.discriminatedUnion('t', [
  z.object({ t: z.literal('msg'), to: ID, ct: z.string().min(40).max(LIMITS.message).regex(/^[A-Za-z0-9_-]+$/) }),
  z.object({ t: z.literal('admit'), id: ID }), z.object({ t: z.literal('remove'), id: ID }),
  z.object({ t: z.literal('ice') }), z.object({ t: z.literal('ping') }), z.object({ t: z.literal('leave') }),
]);

interface Sock { send(s: string): void; close(code?: number, reason?: string): void; terminate(): void; ping(): void; on(ev: string, fn: (...a: never[]) => void): void; readyState: number }
interface Guest { id: string; pub: string; seat: Buffer; seated: boolean; sock: Sock | null; since: number }
interface Room { id: string; proof: Buffer; owner: string; host: string; born: number; emptySince: number; people: Map<string, Guest> }

const sha = (s: string) => createHash('sha256').update(s).digest();
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

export async function rooms(app: FastifyInstance, o: RoomsOptions): Promise<void> {
  const now = o.now ?? Date.now, L = { ...LIMITS, ...o.limits };
  const all = new Map<string, Room>();
  const joins = new Map<string, { n: number; at: number }>();

  const say = (s: Sock | null, m: unknown) => { if (s?.readyState === 1) s.send(JSON.stringify(m)); };
  const bye = (s: Sock | null, code: string) => { say(s, { t: 'err', code }); try { s?.close(4400, code); } catch { /* schon zu */ } };

  /* Kurzlebige TURN-Zugänge (coturn „use-auth-secret“), an eine Zufallszahl statt an ein Konto gebunden. Nur für Personen am Tisch. */
  function ice() {
    const c = o.ice ?? {}, out: { urls: string[]; username?: string; credential?: string }[] = [];
    if (c.stun?.length) out.push({ urls: c.stun });
    if (c.turn?.length && c.turnSecret) {
      const username = Math.floor(now() / 1000 + (c.ttlSeconds ?? 3600)) + ':t' + randomBytes(8).toString('hex');
      out.push({ urls: c.turn, username, credential: createHmac('sha1', c.turnSecret).update(username).digest('base64') });
    }
    return out;
  }
  const card = (g: Guest) => ({ id: g.id, pub: g.pub });
  function tell(r: Room) {
    const on = [...r.people.values()].filter((g) => g.sock);
    const here = on.filter((g) => g.seated).map(card), waiting = on.filter((g) => !g.seated).map(card), host = here.filter((g) => g.id === r.host);
    for (const g of on) say(g.sock, g.id === r.host ? { t: 'here', role: 'host', here, waiting } : g.seated ? { t: 'here', role: 'seated', here } : { t: 'here', role: 'waiting', here: host });
  }
  function end(r: Room, code: string) { all.delete(r.id); for (const g of r.people.values()) { const s = g.sock; g.sock = null; bye(s, code); } }
  function drop(r: Room, g: Guest) { r.people.delete(g.id); if (![...r.people.values()].some((x) => x.sock)) r.emptySince = now(); }

  const sweep = setInterval(() => {
    const t = now();
    for (const r of all.values()) {
      if (t - r.born > L.lifetime) { end(r, 'expired'); continue; }
      if (r.emptySince && t - r.emptySince > L.emptyFor) { end(r, 'expired'); continue; }
      for (const g of [...r.people.values()]) if (!g.sock && g.id !== r.host && t - g.since > (g.seated ? L.awayFor : 30_000)) r.people.delete(g.id);
    }
    for (const [k, v] of joins) if (t - v.at > 60_000) joins.delete(k);
  }, 15_000);
  sweep.unref();
  /* Neustart des Servers: nur die Leitungen schließen. Gespräche laufen direkt weiter und verbinden sich danach neu. */
  app.addHook('preClose', async () => { clearInterval(sweep); for (const r of all.values()) for (const g of r.people.values()) { const s = g.sock; g.sock = null; try { s?.close(1012); } catch { /* schon zu */ } } all.clear(); });

  /* ORDO Meet unter /meet, alte Links unter /gast (der Teil hinter # wird vom Browser nie mitgeschickt) */
  for (const pfad of ['/gast', '/meet']) app.get(pfad, async (_req, reply) => {
    const r = reply as unknown as { sendFile?: (f: string) => unknown };
    reply.header('cache-control', 'no-cache');
    return r.sendFile ? r.sendFile('meet.html') : reply.code(404).send({ error: 'not_found' });
  });

  app.get('/tisch/ws', { websocket: true }, (raw, req) => {
    const sock = raw as unknown as Sock, ip = req.ip;
    let room: Room | null = null, me: Guest | null = null, busy = false, dead = false;
    let budget = L.burst, last = now(), alive = true;
    const j = joins.get(ip);
    if (j && now() - j.at < 60_000) { if (++j.n > L.joinsPerMinute) { bye(sock, 'busy'); return; } } else joins.set(ip, { n: 1, at: now() });

    const late = setTimeout(() => { if (!me) bye(sock, 'late'); }, L.firstMessage);
    const beat = setInterval(() => { if (!alive) { sock.terminate(); return; } alive = false; try { sock.ping(); } catch { /* gleich zu */ } }, 25_000);
    sock.on('pong', () => { alive = true; });
    sock.on('error', () => sock.terminate());
    sock.on('close', () => {
      dead = true; clearTimeout(late); clearInterval(beat);
      if (!room || !me || me.sock !== sock) return;
      me.sock = null; me.since = now();
      if (!me.seated) drop(room, me);
      if (![...room.people.values()].some((g) => g.sock)) room.emptySince = now();
      tell(room);
    });

    async function enter(m: z.infer<typeof Hello>) {
      const proof = sha(m.proof), seat = sha(m.seat);
      let r = all.get(m.room);
      if (m.t === 'open' && !r) {
        const s = m.token ? await o.session(m.token) : null;
        if (dead) return;
        if (!s) return bye(sock, 'no_session');
        r = all.get(m.room);
        if (!r) {
          if (all.size >= L.rooms) return bye(sock, 'busy');
          const mine = [...all.values()].filter((x) => x.owner === s.userId);
          if (mine.length >= L.roomsPerUser) { const idle = mine.find((x) => x.emptySince); if (!idle) return bye(sock, 'limit'); end(idle, 'expired'); }
          r = { id: m.room, proof, owner: s.userId, host: m.id, born: now(), emptySince: 0, people: new Map() };
          all.set(r.id, r);
        }
      }
      if (!r) return bye(sock, 'no_room');
      if (!same(r.proof, proof)) return bye(sock, 'bad_proof');
      let g = r.people.get(m.id);
      if (g) {
        /* Dieselbe Person kommt zurück (Netzwechsel, neu geladen). Der Platz gehört nur, wer das Platzgeheimnis kennt. */
        if (!same(g.seat, seat) || g.pub !== m.pub) return bye(sock, 'bad_proof');
        const old = g.sock; g.sock = null; if (old && old !== sock) bye(old, 'replaced');
      } else {
        if (m.id === r.host && r.people.size) return bye(sock, 'bad_proof');
        const isHost = m.id === r.host && m.t === 'open';
        if (!isHost && [...r.people.values()].filter((x) => !x.seated).length >= L.waiting) return bye(sock, 'full');
        g = { id: m.id, pub: m.pub, seat, seated: isHost, sock: null, since: now() };
        r.people.set(g.id, g);
      }
      g.sock = sock; g.since = now(); r.emptySince = 0; room = r; me = g; clearTimeout(late);
      say(sock, { t: 'ok', role: g.id === r.host ? 'host' : g.seated ? 'seated' : 'waiting', now: now() });
      if (g.seated) say(sock, { t: 'ice', servers: ice() });
      tell(r);
    }

    sock.on('message', ((data: Buffer) => {
      const t = now(); budget = Math.min(L.burst, budget + ((t - last) / 1000) * L.perSecond); last = t; alive = true;
      if (budget < 1) return; budget--;
      if (data.length > L.message + 1024) return bye(sock, 'too_big');
      let j: unknown; try { j = JSON.parse(String(data)); } catch { return; }
      if (!room || !me) {
        const h = Hello.safeParse(j);
        if (!h.success || busy) return;
        busy = true;
        enter(h.data).catch(() => bye(sock, 'busy')).finally(() => { busy = false; });
        return;
      }
      if (me.sock !== sock) return;
      const p = Next.safeParse(j); if (!p.success) return;
      const m = p.data, r = room, isHost = me.id === r.host;
      if (m.t === 'ping') say(sock, { t: 'pong', now: t });
      else if (m.t === 'ice') { if (me.seated) say(sock, { t: 'ice', servers: ice() }); }
      else if (m.t === 'msg') {
        const to = r.people.get(m.to);
        /* Wartende und Gastgeber dürfen miteinander sprechen, sonst nur Personen am Tisch untereinander */
        if (!to || to === me || !((me.seated && to.seated) || (isHost && !to.seated) || (!me.seated && to.id === r.host))) return;
        say(to.sock, { t: 'msg', from: me.id, ct: m.ct });
      } else if (m.t === 'admit') {
        const g = r.people.get(m.id);
        if (!isHost || !g || g.seated) return;
        if ([...r.people.values()].filter((x) => x.seated).length >= L.seats) {
          const gone = [...r.people.values()].find((x) => x.seated && !x.sock); // wer weggebrochen ist, macht Platz
          if (!gone) return say(sock, { t: 'err', code: 'table_full' });
          r.people.delete(gone.id);
        }
        g.seated = true; say(g.sock, { t: 'ice', servers: ice() }); tell(r);
      } else if (m.t === 'remove') {
        const g = r.people.get(m.id);
        if (!isHost || !g || g === me) return;
        const s = g.sock; g.sock = null; drop(r, g); bye(s, 'removed'); tell(r);
      } else if (m.t === 'leave') {
        me.sock = null;
        if (isHost) me.since = t; else drop(r, me); // der Platz des Gastgebers bleibt sein Platz
        if (![...r.people.values()].some((g) => g.sock)) all.delete(r.id);
        tell(r); try { sock.close(1000); } catch { /* schon zu */ }
      }
    }) as never);
  });
}
