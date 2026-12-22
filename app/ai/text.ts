/* Wörter: Schreibweise vereinheitlichen, zerlegen, unscharf vergleichen. Kennt weder Zeit noch Absicht. */

const cache = new Map<string, string>();
/** Vergleichsform: „Über“, „ueber“ und „uber“ werden gleich. Nur zum Vergleichen, nie zum Anzeigen. */
export function key(s: string): string {
  let k = cache.get(s); if (k !== undefined) return k;
  k = s.normalize('NFC').toLowerCase().replace(/ä|ae/g, 'a').replace(/ö|oe/g, 'o').replace(/ü|ue/g, 'u').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (cache.size > 5000) cache.clear();
  cache.set(s, k); return k;
}
/** Wortmenge aus einer Zeile normalem Deutsch */
export const W = (line: string): Set<string> => new Set(line.trim().split(/\s+/).map(key));

export type Art = 'wort' | 'zahl' | 'uhr' | 'datum' | 'mail' | 'zeichen';
/** a/b = Stelle im ursprünglichen Satz */
export interface Tok { t: string; raw: string; a: number; b: number; art: Art }

const LEX = /(?<mail>[\p{L}\d._%+-]+@[\p{L}\d.-]+\.\p{L}{2,})|(?<datum>\d{4}-\d{2}-\d{2}|\d{1,2}\.\s?\d{1,2}\.(?:\s?\d{4}(?!\d)|\d{2}(?![\d:]))?)|(?<uhr>\d{1,2}:\d{2}(?!\d)|\d{1,2}\.\d{2}(?![\d.]))|(?<zahl>\d+(?:,\d+)?)|(?<wort>\p{L}[\p{L}\p{M}\d]*(?:['’\-]\p{L}[\p{L}\p{M}\d]*)*)|(?<zeichen>[^\s])/gu;
export function tokens(s: string): Tok[] {
  const out: Tok[] = [];
  for (const m of s.matchAll(LEX)) {
    const art = (Object.entries(m.groups!).find(([, v]) => v !== undefined)![0]) as Art;
    out.push({ t: key(m[0]), raw: m[0], a: m.index, b: m.index + m[0].length, art });
  }
  return out;
}
/** Ursprünglicher Wortlaut einer Tokenfolge; zwischen nicht benachbarten Stücken ein Leerzeichen */
export function wortlaut(src: string, ts: readonly Tok[]): string {
  let s = '', prev: Tok | undefined;
  for (const t of ts) { if (prev) s += prev.b === t.a ? '' : src.slice(prev.b, t.a).trim() === '' && !/^[,;.!?:]$/.test(t.raw) ? ' ' : /^[,;.!?:]$/.test(t.raw) ? '' : ' '; s += t.raw; prev = t; }
  return s.replace(/^[\s,;:.\-–!?]+|[\s,;:\-–!?]+$/g, '').replace(/(?<=\p{L}{3})\.$/u, '').trim();
}

/** Tippfehler-Abstand mit Vertauschung; bricht über `max` ab */
export function abstand(a: string, b: string, max = 2): number {
  if (a === b) return 0; if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let min = i;
    for (let j = 1; j <= b.length; j++) {
      const k = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p[j]! + 1, c[j - 1]! + 1, p[j - 1]! + k);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2]! + 1);
      c.push(v); if (v < min) min = v;
    }
    if (min > max) return max + 1;
    p2 = p; p = c;
  }
  return p[b.length]!;
}
/** Ähnlichkeit zweier Wörter in Vergleichsform: 1 gleich … 0 fremd */
export function aehnlich(q: string, w: string): number {
  if (q === w) return 1;
  const n = Math.min(q.length, w.length);
  if (n >= 3 && (w === q + 's' || q === w + 's')) return 0.95;                              // Miras, Schulz’
  if (n >= 4 && (w.startsWith(q) || q.startsWith(w))) return 0.85;                            // Zahnarzt – Zahnarzttermin
  if (n >= 5 && (w.endsWith(q) || q.endsWith(w))) return 0.8;                                  // Termin beim Hautarzt – Arzt
  const max = n >= 8 || (n >= 6 && q.slice(0, 4) === w.slice(0, 4)) ? 2 : n >= 5 ? 1 : n === 4 && q[0] === w[0] && q.length === w.length ? 1 : 0;
  if (max && abstand(q, w, max) <= max) return 0.75;
  return 0;
}
