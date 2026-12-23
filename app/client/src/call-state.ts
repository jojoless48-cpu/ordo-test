/* Was auf dem Tisch liegt: ein kleiner gemeinsamer Stand, der direkt zwischen den Geräten abgeglichen wird.
   Pro Feld gewinnt die letzte Änderung (Lamport-Zähler, bei Gleichstand die größere Kennung). Reihenfolge und
   doppelte Nachrichten sind egal, alle kommen beim selben Stand an. Neue bekommen den ganzen Stand.
   Alles von außen wird geprüft und begrenzt; unbekannte Felder werden verworfen. */
export type KnotKind = 'entscheidung' | 'aufgabe' | 'frage';
export const PAPERS = ['weiss', 'butter', 'salbei', 'himmel', 'rose', 'flieder'] as const;
export type TablePaper = typeof PAPERS[number];

/** Zustand einer Person; nur sie selbst darf ihn ändern */
export interface Presence { mic: boolean; cam: boolean; away: boolean; whisper: boolean; screen: boolean; hand: number; writes: string }
export interface CardHead { art: 'notiz' | 'liste'; by: string; paper: TablePaper }
export interface CardItem { t: string; done: boolean; o: number }
export interface Knot { art: KnotKind; t: string; by: string; name: string; at: number }
export type Entry = [key: string, value: unknown, clock: number, by: string];

export const LIMITS = { text: 4000, title: 120, item: 200, items: 60, knot: 200, name: 40, cards: 24, knots: 100, entries: 2500, message: 60_000, jump: 1_000_000 };
const ID = '[A-Za-z0-9_-]{6,40}';
const RE = {
  seat: new RegExp(`^s/(${ID})$`), pres: new RegExp(`^d/(${ID})$`),
  card: new RegExp(`^k/(${ID})$`), cardPos: new RegExp(`^k/(${ID})/x$`), cardText: new RegExp(`^k/(${ID})/t$`), cardGone: new RegExp(`^k/(${ID})/w$`), cardItem: new RegExp(`^k/(${ID})/i/(${ID})$`),
  knot: new RegExp(`^n/(${ID})$`), id: new RegExp(`^${ID}$`),
};
const num = (v: unknown, lo: number, hi: number): number | null => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
/** Steuerzeichen und Zeichen, die die Schreibrichtung umdrehen, haben in fremdem Text nichts verloren */
export const cleanText = (v: unknown, max: number): string => typeof v === 'string' ? v.slice(0, max * 2).replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '').slice(0, max) : '';
export const cleanName = (v: unknown): string => cleanText(v, LIMITS.name).replace(/\s+/g, ' ').trim();

/** Wert prüfen und auf das Erlaubte zurechtschneiden; undefined = verwerfen */
function check(key: string, v: unknown, from: string): unknown {
  let m: RegExpMatchArray | null;
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  if ((m = key.match(RE.seat))) { if (m[1] !== from || !Array.isArray(v)) return undefined; const x = num(v[0], -7, 7); return x == null ? undefined : [x]; }
  if ((m = key.match(RE.pres))) {
    if (m[1] !== from) return undefined;
    return { mic: o.mic === true, cam: o.cam === true, away: o.away === true, whisper: o.whisper === true, screen: o.screen === true, hand: num(o.hand, 0, 1e15) ?? 0, writes: typeof o.writes === 'string' && RE.id.test(o.writes) ? o.writes : '' } satisfies Presence;
  }
  if (RE.card.test(key)) { if (o.art !== 'notiz' && o.art !== 'liste') return undefined; return { art: o.art, by: typeof o.by === 'string' && RE.id.test(o.by) ? o.by : from, paper: PAPERS.includes(o.paper as TablePaper) ? o.paper as TablePaper : 'weiss' } satisfies CardHead; }
  if (RE.cardPos.test(key)) { if (!Array.isArray(v)) return undefined; const x = num(v[0], -1, 1), y = num(v[1], -1, 1), z = num(v[2], 0, 1e9); return x == null || y == null || z == null ? undefined : [x, y, z]; }
  if (RE.cardText.test(key)) return typeof v === 'string' ? cleanText(v, LIMITS.text) : undefined;
  if (RE.cardGone.test(key)) return v === true;
  if (RE.cardItem.test(key)) return v === null ? null : { t: cleanText(o.t, LIMITS.item), done: o.done === true, o: num(o.o, 0, 1e9) ?? 0 } satisfies CardItem;
  if (RE.knot.test(key)) {
    if (v === null) return null;
    if (o.art !== 'entscheidung' && o.art !== 'aufgabe' && o.art !== 'frage') return undefined;
    return { art: o.art, t: cleanText(o.t, LIMITS.knot), by: typeof o.by === 'string' && RE.id.test(o.by) ? o.by : from, name: cleanName(o.name), at: num(o.at, 0, 1e15) ?? 0 } satisfies Knot;
  }
  return undefined;
}

export interface TableCard extends CardHead { id: string; x: number; y: number; z: number; text: string; items: (CardItem & { id: string })[] }

/** Was der Tisch über die Leute weiß: wer gerade da ist und unter welchem Namen der Gastgeber sie hereingelassen hat */
export interface TableWho { here?(id: string): boolean; name?(id: string): string | undefined }

export class TableState {
  private m = new Map<string, { v: unknown; c: number; by: string }>();
  /** Wer einen Knoten geknüpft hat und wann, festgehalten beim ersten Mal; Ändern und Lösen ändert das nie */
  private origin = new Map<string, Pick<Knot, 'by' | 'name' | 'at'>>();
  private clock = 0;
  constructor(readonly me: string, private who: TableWho = {}) {}

  /** Knoten: nur wer ihn knüpft, steht als Urheber drin. Neu von jemand anderem als dem Urheber wird nur angenommen,
      wenn der Urheber nicht am Tisch ist (dann kann er nur weitergereicht ankommen). undefined = verwerfen */
  private author(key: string, v: unknown, from: string): unknown {
    if (!v || !RE.knot.test(key)) return v;
    const k = v as Knot, o = this.origin.get(key);
    if (o) return { ...k, ...o };
    if (k.by !== from && (from === this.me || k.by === this.me || this.who.here?.(k.by))) return undefined;
    const first = { by: k.by, name: this.who.name?.(k.by) ?? k.name, at: k.at };
    this.origin.set(key, first);
    return { ...k, ...first };
  }

  /** Eigene Änderung; liefert den Eintrag zum Verschicken oder null, wenn er ungültig oder unverändert ist */
  set(key: string, value: unknown): Entry | null {
    if (this.full(key)) return null;
    const v = this.author(key, check(key, value, this.me), this.me);
    if (v === undefined) return null;
    const cur = this.m.get(key);
    if (cur && JSON.stringify(cur.v) === JSON.stringify(v)) return null;
    const c = ++this.clock;
    this.m.set(key, { v, c, by: this.me });
    return [key, v, c, this.me];
  }
  /** Einträge von `from` übernehmen; liefert die Schlüssel, die sich geändert haben */
  merge(from: string, entries: unknown): string[] {
    const out: string[] = [];
    if (!Array.isArray(entries)) return out;
    for (const e of entries.slice(0, LIMITS.entries)) {
      if (!Array.isArray(e) || typeof e[0] !== 'string' || typeof e[2] !== 'number' || !Number.isSafeInteger(e[2]) || e[2] < 1 || typeof e[3] !== 'string' || !RE.id.test(e[3])) continue;
      const [key, raw, c, by] = e as Entry;
      if (c > this.clock + LIMITS.jump) continue; // niemand darf den Zähler so weit drehen, dass andere nichts mehr ändern können
      const cur = this.m.get(key);
      if (!cur && this.full(key)) continue;
      const v = this.author(key, check(key, raw, from), from);
      if (v === undefined) continue;
      this.clock = Math.max(this.clock, c);
      if (cur && (cur.c > c || (cur.c === c && cur.by >= by))) continue;
      const same = cur && JSON.stringify(cur.v) === JSON.stringify(v);
      this.m.set(key, { v, c, by });
      if (!same) out.push(key);
    }
    return out;
  }
  private full(key: string): boolean {
    if (this.m.has(key)) return false;
    if (this.m.size >= LIMITS.entries) return true;
    if (RE.card.test(key)) return this.cards().length >= LIMITS.cards;
    if (RE.knot.test(key)) return this.knots().length >= LIMITS.knots;
    return false;
  }
  /** Ganzer Stand in Paketen, die sicher durch den Datenkanal passen */
  *snapshot(maxChars = 12_000): Generator<Entry[]> {
    let part: Entry[] = [], n = 0;
    for (const [k, e] of this.m) {
      if ((k.startsWith('s/') || k.startsWith('d/')) && k.slice(2) !== this.me) continue; // jede Person meldet nur sich selbst
      const x: Entry = [k, e.v, e.c, e.by], len = JSON.stringify(x).length;
      if (part.length && n + len > maxChars) { yield part; part = []; n = 0; }
      part.push(x); n += len;
    }
    if (part.length) yield part;
  }
  /** Eine Person ist wirklich gegangen: ihr Platz und ihre Meldung verschwinden, ihre Zettel bleiben */
  forget(id: string): void { this.m.delete('s/' + id); this.m.delete('d/' + id); }

  /** wie weit jemand mit dem Stuhl an der Tischkante entlanggerückt ist (Bogenmaß) */
  seat(id: string): number { return (this.m.get('s/' + id)?.v as [number] | undefined)?.[0] ?? 0; }
  presence(id: string): Presence | undefined { return this.m.get('d/' + id)?.v as Presence | undefined; }
  card(id: string): TableCard | undefined {
    const h = this.m.get('k/' + id)?.v as CardHead | undefined;
    if (!h || this.m.get(`k/${id}/w`)?.v === true) return undefined;
    const [x, y, z] = (this.m.get(`k/${id}/x`)?.v as [number, number, number] | undefined) ?? [0, 0, 0];
    const items: TableCard['items'] = [], pre = `k/${id}/i/`;
    if (h.art === 'liste') for (const [k, e] of this.m) if (k.startsWith(pre) && e.v) items.push({ ...(e.v as CardItem), id: k.slice(pre.length) });
    items.sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1));
    return { ...h, id, x, y, z, text: (this.m.get(`k/${id}/t`)?.v as string | undefined) ?? '', items };
  }
  cards(): TableCard[] { const out: TableCard[] = []; for (const k of this.m.keys()) if (RE.card.test(k)) { const c = this.card(k.slice(2)); if (c) out.push(c); } return out.sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1)); }
  knots(): (Knot & { id: string })[] { const out: (Knot & { id: string })[] = []; for (const [k, e] of this.m) if (k.startsWith('n/') && e.v) { const n = e.v as Knot; out.push({ ...n, name: this.who.name?.(n.by) ?? n.name, id: k.slice(2) }); } return out.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); }
  /** Meldungen in der Reihenfolge, in der die Hände hochgingen */
  hands(ids: string[]): string[] { return ids.filter((i) => (this.presence(i)?.hand ?? 0) > 0).sort((a, b) => this.presence(a)!.hand - this.presence(b)!.hand || (a < b ? -1 : 1)); }
}
