/* Seitenteile (Kontakte, Kalender): am Rand versteckt, angehängt neben der Fläche oder als loses Fenster. Lage und Größe merkt sich dieses Gerät. */
export type Seite = 'links' | 'rechts';
export interface Lage { art: 'rand' | 'fest' | 'frei'; seite: Seite; b: number; x: number; y: number; w: number; h: number; auf: boolean }
export type Teil = 'kontakte' | 'kalender';
export const MIN = 300, FLAECHE = 380, /** So breit muss die Mitte für die Suchzeile mindestens bleiben */ MITTE = 330;
const START: Record<Teil, Lage> = { kontakte: { art: 'rand', seite: 'links', b: 0, x: 90, y: 100, w: 380, h: 560, auf: false }, kalender: { art: 'rand', seite: 'rechts', b: 0, x: 480, y: 100, w: 440, h: 620, auf: false } };
const KEY = 'ordo-teile', zahl = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
export function lies(): Record<Teil, Lage> {
  let j: Partial<Record<Teil, Partial<Lage>>> = {}; try { j = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* von vorn */ }
  const eins = (t: Teil): Lage => { const s = START[t], g = j[t] ?? {}; return { art: g.art === 'fest' || g.art === 'frei' ? g.art : 'rand', seite: g.seite === 'links' || g.seite === 'rechts' ? g.seite : s.seite, b: zahl(g.b, s.b), x: zahl(g.x, s.x), y: zahl(g.y, s.y), w: zahl(g.w, s.w), h: zahl(g.h, s.h), auf: g.auf === true }; };
  return { kontakte: eins('kontakte'), kalender: eins('kalender') };
}
export const merke = (l: Record<Teil, Lage>): void => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* gilt dann bis zum Schließen */ } };
const grenze = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));
/** Loses Fenster bleibt immer greifbar im Bild */
export function halte(l: Lage, W: number, H: number): Lage { const w = grenze(l.w, MIN, W - 16), h = grenze(l.h, 260, H - 72); return { ...l, w, h, x: grenze(l.x, 8, W - w - 8), y: grenze(l.y, 64, H - h - 8) }; }
/** Breiten angehängter Teile: die Fläche behält immer Platz; wird es eng, geben alle gleichmäßig nach */
export function verteile(breiten: number[], W: number): number[] { const soll = breiten.map((b) => Math.max(MIN, b)), summe = soll.reduce((a, b) => a + b, 0), da = W - FLAECHE; return summe <= da ? soll : soll.map((b) => Math.max(MIN, Math.floor((b * da) / summe))); }
