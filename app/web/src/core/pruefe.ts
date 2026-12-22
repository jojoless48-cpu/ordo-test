/* Alles, was von außen in den Speicher kommt (Sicherung, Abgleich, Tresor), muss die Form des Modells haben. Unbekanntes und Kaputtes fällt weg, Überlanges wird gekürzt. */
import type { Entity } from './model.js';
import { ARBEIT } from './model.js';
import { pruefeAussehen } from './aussehen.js';
type R = Record<string, unknown>;
export const MAX_TEXT = 60_000;
const PAPER = ['weiss', 'butter', 'salbei', 'himmel', 'rose', 'flieder'], DAY = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, ID = /^[A-Za-z0-9_-]{1,64}$/;
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : ''), num = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const day = (v: unknown): string | undefined => (typeof v === 'string' && DAY.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined);
const opt = (o: R, k: string, v: unknown) => { if (v !== undefined && v !== '') o[k] = v; };
/** Saubere Fassung oder null */
export function pruefe(e: unknown): Entity | null {
  if (!e || typeof e !== 'object') return null; const x = e as R; if (typeof x.id !== 'string' || !ID.test(x.id)) return null;
  const o: R = { id: x.id, k: x.k, created: num(x.created, 0, 8.64e15, 0) }, ort = () => { o.x = num(x.x, -1e6, 1e6, 0); o.y = num(x.y, -1e6, 1e6, 0); o.w = num(x.w, 60, 4000, 260); o.z = num(x.z, 0, 1e9, 1); };
  switch (x.k) {
    case 'note': ort(); o.h = num(x.h, 40, 4000, 160); o.text = str(x.text, MAX_TEXT); o.paper = PAPER.includes(x.paper as string) ? x.paper : 'weiss'; break;
    case 'list': ort(); o.title = str(x.title, 500); break;
    case 'task': if (typeof x.list !== 'string' || !ID.test(x.list)) return null; o.list = x.list; o.text = str(x.text, 4000); o.done = x.done === true; o.order = num(x.order, -1e9, 1e9, 0); if (o.done) opt(o, 'doneAt', typeof x.doneAt === 'number' ? x.doneAt : undefined); opt(o, 'due', day(x.due)); break;
    case 'event': {
      const d = day(x.day); if (!d) return null; o.title = str(x.title, 500); o.day = d; o.mins = num(x.mins, 0, 10080, 60); opt(o, 'time', typeof x.time === 'string' && TIME.test(x.time) ? x.time : undefined); opt(o, 'place', str(x.place, 500)); opt(o, 'note', str(x.note, 8000));
      if (Array.isArray(x.with)) { const w = x.with.filter((i): i is string => typeof i === 'string' && ID.test(i)).slice(0, 100); if (w.length) o.with = w; }
      opt(o, 'konto', str(x.konto, 64)); opt(o, 'fern', str(x.fern, 600));
      const r = x.repeat as R | undefined; if (r && typeof r === 'object' && ['day', 'week', 'month'].includes(r.unit as string)) { const p: R = { unit: r.unit, every: Math.round(num(r.every, 1, 400, 1)) }; if (Array.isArray(r.weekdays)) { const w = [...new Set(r.weekdays.filter((i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) <= 6))]; if (w.length) p.weekdays = w; } opt(p, 'until', day(r.until)); if (Array.isArray(r.skip)) { const s = r.skip.filter((i) => day(i)).slice(0, 2000); if (s.length) p.skip = s; } o.repeat = p; } break;
    }
    case 'contact': o.name = str(x.name, 200); for (const [k, n] of [['firm', 200], ['role', 200], ['email', 254], ['phone', 80], ['note', 8000], ['met', 500], ['mobil', 80], ['web', 300], ['adresse', 400]] as const) opt(o, k, str(x[k], n)); if (typeof x.metDay === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.metDay)) o.metDay = x.metDay; if (Array.isArray(x.links)) { const l = x.links.filter((y): y is string => typeof y === 'string' && /^https?:\/\//i.test(y)).slice(0, 20).map((y) => y.slice(0, 1000)); if (l.length) o.links = l; } break;
    case 'bild': if (typeof x.fuer !== 'string' || typeof x.daten !== 'string' || x.daten.length > 3_000_000 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.daten)) return null; o.fuer = x.fuer; o.daten = x.daten; break;
    case 'konto': { const sv = (v: unknown) => { const y = v as R | undefined; return y && typeof y.host === 'string' && /^[A-Za-z0-9.-]{1,253}$/.test(y.host) ? { host: y.host, port: num(y.port, 1, 65535, 993), tls: y.tls === true } : undefined; }; o.mail = str(x.mail, 254); o.name = str(x.name, 200); o.benutzer = str(x.benutzer, 254); o.passwort = str(x.passwort, 1000); opt(o, 'imap', sv(x.imap)); opt(o, 'smtp', sv(x.smtp)); const d = x.dav as R | undefined; if (d) o.dav = { ...(str(d.kalender, 500) ? { kalender: str(d.kalender, 500) } : {}), ...(str(d.kontakte, 500) ? { kontakte: str(d.kontakte, 500) } : {}) }; opt(o, 'ics', str(x.ics, 2000)); opt(o, 'fehler', str(x.fehler, 40)); if (x.stand && typeof x.stand === 'object') o.stand = x.stand; break; }
    case 'brief': { const ad = (v: unknown) => { const y = (v ?? {}) as R; return { n: str(y.n, 200), a: str(y.a, 254) }; }, ads = (v: unknown) => (Array.isArray(v) ? v.slice(0, 50).map(ad) : []); if (typeof x.konto !== 'string') return null; o.konto = x.konto; o.ordner = x.ordner === 'aus' ? 'aus' : 'ein'; o.uid = num(x.uid, 0, 2 ** 32, 0); o.mid = str(x.mid, 500); o.bezug = Array.isArray(x.bezug) ? x.bezug.filter((b): b is string => typeof b === 'string').slice(-20).map((b) => b.slice(0, 500)) : []; o.von = ad(x.von); o.an = ads(x.an); o.kopie = ads(x.kopie); opt(o, 'antwortAn', str(x.antwortAn, 254)); o.betreff = str(x.betreff, 300); o.text = str(x.text, MAX_TEXT); o.neu = x.neu === true; o.rund = x.rund === true; o.anh = Array.isArray(x.anh) ? x.anh.slice(0, 30).map((y) => ({ n: str((y as R)?.n, 200), g: num((y as R)?.g, 0, 1e12, 0) })) : []; break; }
    case 'log': o.what = str(x.what, 1000); o.to = str(x.to, 500); o.ok = x.ok === true; break;
    case 'settings': { if (x.id !== 'settings') return null; const a = (x.ai ?? {}) as R; o.name = str(x.name, 80); o.dark = ['auto', 'an', 'aus'].includes(x.dark as string) ? x.dark : 'auto'; o.ai = { on: a.on === true, url: str(a.url, 200), model: str(a.model, 100) }; if (x.seenIntro === true) o.seenIntro = true; if (x.aussehen) o.aussehen = pruefeAussehen(x.aussehen); if (x.eingerichtet === true) o.eingerichtet = true; if (x.profil && typeof x.profil === 'object') { const p = x.profil as R; o.profil = { arbeit: Array.isArray(p.arbeit) ? p.arbeit.filter((y) => typeof y === 'string' && Object.hasOwn(ARBEIT, y)) : [], anrede: p.anrede === 'du' ? 'du' : 'sie', laenge: p.laenge === 'ausfuehrlich' ? 'ausfuehrlich' : 'kurz' }; } if (x.entwuerfe && typeof x.entwuerfe === 'object') o.entwuerfe = Object.fromEntries(Object.entries(x.entwuerfe as R).slice(0, 200).map(([w, v]) => [w, { b: str((v as R)?.b, 300), t: str((v as R)?.t, MAX_TEXT) }])); break; }
    default: return null;
  }
  return o as unknown as Entity;
}
