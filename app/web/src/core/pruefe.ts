/* Alles, was von außen in den Speicher kommt (Sicherung, Abgleich, Tresor), muss die Form des Modells haben. Unbekanntes und Kaputtes fällt weg, Überlanges wird gekürzt. */
import type { Entity } from './model.js';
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
      const r = x.repeat as R | undefined; if (r && typeof r === 'object' && ['day', 'week', 'month'].includes(r.unit as string)) { const p: R = { unit: r.unit, every: Math.round(num(r.every, 1, 400, 1)) }; if (Array.isArray(r.weekdays)) { const w = [...new Set(r.weekdays.filter((i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) <= 6))]; if (w.length) p.weekdays = w; } opt(p, 'until', day(r.until)); if (Array.isArray(r.skip)) { const s = r.skip.filter((i) => day(i)).slice(0, 2000); if (s.length) p.skip = s; } o.repeat = p; } break;
    }
    case 'contact': o.name = str(x.name, 200); for (const [k, n] of [['firm', 200], ['role', 200], ['email', 254], ['phone', 80], ['note', 8000], ['met', 500]] as const) opt(o, k, str(x[k], n)); break;
    case 'log': o.what = str(x.what, 1000); o.to = str(x.to, 500); o.ok = x.ok === true; break;
    case 'settings': { if (x.id !== 'settings') return null; const a = (x.ai ?? {}) as R; o.name = str(x.name, 80); o.dark = ['auto', 'an', 'aus'].includes(x.dark as string) ? x.dark : 'auto'; o.ai = { on: a.on === true, url: str(a.url, 200), model: str(a.model, 100) }; if (x.seenIntro === true) o.seenIntro = true; break; }
    default: return null;
  }
  return o as unknown as Entity;
}
