/* Bremsen: gegen Passwort-Raten (dauerhaft in der Datenbank) und gegen Überlasten (im Speicher).
   Geraten wird gezählt, BEVOR geprüft wird: sonst kämen viele gleichzeitige Versuche an der Bremse vorbei. */
import { createHmac } from 'node:crypto';
import { isIPv6 } from 'node:net';
import type { Db } from './db.js';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
interface Rule { free: number; base: number; max: number; forget: number }
/* je Konto UND Herkunft: 10 frei, dann 30 s, 1 min, 2 min … höchstens 1 h */
const PAIR: Rule = { free: 10, base: 30_000, max: HOUR, forget: DAY };
/* je Herkunft über alle Konten (ein Passwort bei vielen Konten probieren) */
const ORIGIN: Rule = { free: 50, base: MIN, max: HOUR, forget: DAY };
/* je Konto über alle Herkünfte (viele Rechner raten): kurz, und nie für Herkünfte, die sich hier schon angemeldet haben */
const ACCOUNT: Rule = { free: 100, base: MIN, max: 15 * MIN, forget: DAY };

/* IPv6: ein Anschluss hat ein ganzes /64, einzelne Adressen zu zählen wäre wirkungslos */
export function network(ip: string): string {
  const v4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i); if (v4) return v4[1]!;
  if (!isIPv6(ip)) return ip;
  const [a = '', b = ''] = ip.split('%')[0]!.split('::'), l = a.split(':').filter(Boolean), r = b.split(':').filter(Boolean);
  const all = ip.includes('::') ? [...l, ...Array<string>(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r] : l;
  return all.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(':') + '::/64';
}

export interface Pass { ok: boolean; retryAfter: number; success: () => Promise<void> }

export class Guard {
  constructor(private db: Db, private secret: string, private now: () => number) {}
  private key(...p: string[]) { return createHmac('sha256', this.secret).update('bremse:' + JSON.stringify(p)).digest('base64url'); }

  /* Zählt einen Versuch in einem Schritt (keine Lücke bei gleichzeitigen Anfragen). Ergebnis: ms bis zum nächsten erlaubten Versuch, 0 = erlaubt. */
  private async take(key: string, r: Rule): Promise<number> {
    const t = this.now();
    const row = (await this.db.query<{ n: number }>(`INSERT INTO attempts (key,n,last_at,blocked_until,expires_at) VALUES ($1,1,$2,0,$3)
      ON CONFLICT (key) DO UPDATE SET n = CASE WHEN attempts.last_at < $4 THEN 1 ELSE attempts.n + 1 END, last_at = $2, expires_at = $3
      WHERE attempts.blocked_until <= $2 RETURNING n`, [key, t, t + r.forget, t - r.forget]))[0];
    if (!row) return Math.max(1, Number((await this.db.query<{ u: string }>('SELECT blocked_until AS u FROM attempts WHERE key = $1', [key]))[0]?.u ?? 0) - t);
    if (row.n >= r.free) await this.db.query('UPDATE attempts SET blocked_until = $2 WHERE key = $1 AND n = $3', [key, t + Math.min(r.max, r.base * 2 ** Math.min(20, row.n - r.free)), row.n]);
    return 0;
  }
  private async refund(key: string, r: Rule) {
    await this.db.query('UPDATE attempts SET n = GREATEST(n - 1, 0), blocked_until = CASE WHEN n - 1 < $2 THEN 0 ELSE blocked_until END WHERE key = $1', [key, r.free]);
  }

  /* Vor jeder Prüfung eines Passworts oder Wiederherstellungsschlüssels */
  async attempt(kind: string, account: string, ip: string): Promise<Pass> {
    const net = network(ip), pair = this.key(kind, 'paar', account, net), origin = this.key(kind, 'herkunft', net), acc = this.key(kind, 'konto', account), good = this.key('bekannt', account, net);
    const no = (ms: number): Pass => ({ ok: false, retryAfter: Math.ceil(ms / 1000), success: async () => {} });
    let ms = await this.take(pair, PAIR); if (ms) return no(ms);
    ms = await this.take(origin, ORIGIN); if (ms) { await this.refund(pair, PAIR); return no(ms); }
    const known = (await this.db.query('SELECT 1 FROM attempts WHERE key = $1 AND expires_at > $2', [good, this.now()])).length > 0;
    if (!known) { ms = await this.take(acc, ACCOUNT); if (ms) { await this.refund(pair, PAIR); await this.refund(origin, ORIGIN); return no(ms); } }
    return { ok: true, retryAfter: 0, success: async () => {
      await this.db.query('DELETE FROM attempts WHERE key = $1', [pair]);
      await this.refund(origin, ORIGIN); if (!known) await this.refund(acc, ACCOUNT);
      await this.db.query('INSERT INTO attempts (key,n,last_at,expires_at) VALUES ($1,1,$2,$3) ON CONFLICT (key) DO UPDATE SET last_at = $2, expires_at = $3', [good, this.now(), this.now() + 90 * DAY]);
    } };
  }

  /* Einfache Obergrenze je Zeitfenster (Registrieren, Konten abfragen …) */
  async window(kind: string, who: string, max: number, ms: number): Promise<number> {
    const t = this.now(), slot = Math.floor(t / ms);
    const n = (await this.db.query<{ n: number }>('INSERT INTO attempts (key,n,last_at,expires_at) VALUES ($1,1,$2,$3) ON CONFLICT (key) DO UPDATE SET n = attempts.n + 1, last_at = $2 RETURNING n',
      [this.key(kind, 'fenster', who, String(slot)), t, (slot + 1) * ms]))[0]!.n;
    return n > max ? Math.ceil(((slot + 1) * ms - t) / 1000) : 0;
  }
  async cleanup() { await this.db.query('DELETE FROM attempts WHERE expires_at < $1 AND blocked_until < $1', [this.now()]); await this.db.query('DELETE FROM sessions WHERE expires_at < $1', [this.now()]); }
}

/* Anfragen je Herkunft: großzügig, nur gegen Überfluten. Neustart setzt zurück, das ist hier in Ordnung. */
export class Flood {
  private m = new Map<string, { left: number; at: number }>();
  constructor(private burst: number, private perSecond: number, private now: () => number) {}
  hit(who: string): boolean {
    const t = this.now(), b = this.m.get(who) ?? { left: this.burst, at: t };
    b.left = Math.min(this.burst, b.left + Math.max(0, t - b.at) / 1000 * this.perSecond); b.at = t;
    if (!this.m.has(who)) { if (this.m.size > 20_000) this.sweep(); this.m.set(who, b); }
    if (b.left < 1) return false;
    b.left--; return true;
  }
  sweep() { const t = this.now(); for (const [k, b] of this.m) if (b.left + (t - b.at) / 1000 * this.perSecond >= this.burst) this.m.delete(k); }
}

/* scrypt kostet absichtlich viel: höchstens 4 zugleich, begrenzte Warteschlange */
export class Gate {
  private running = 0; private waiting: (() => void)[] = [];
  constructor(private max = 4, private queue = 200) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.running >= this.max) {
      if (this.waiting.length >= this.queue) throw Object.assign(new Error('busy'), { statusCode: 503 });
      await new Promise<void>((r) => this.waiting.push(r));
    } else this.running++;
    try { return await fn(); } finally { const n = this.waiting.shift(); if (n) n(); else this.running--; }
  }
}
