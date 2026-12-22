/* Post aus allen Konten, geordnet nach Menschen. Holt über das Programm (programm/post.ts), legt alles verschlüsselt in den Tresor. */
import { newId, type Adresse, type Brief, type Contact, type Entity, type Id, type Konto } from './model.js';
import { pruefe } from './pruefe.js';
import type { Store } from './store.js';
import { parseVcards } from './vcard.js';

type Aufruf = (was: string, args: unknown[]) => Promise<{ wert?: unknown; fehler?: string }>;
declare global { interface Window { ordoProgramm?: { groesse(f: number): void; post?: Aufruf; fassung?(): Promise<Fassung | null>; beiFassung?(f: (s: Fassung) => void): void; neustart?(): void } } }
/** Stand des Programms: neu = es gibt eine neuere, fertig = geladen und wird beim Schließen eingesetzt */
export interface Fassung { version: string; neu: string | null; fertig: boolean }
export const POST_DA = (): boolean => !!window.ordoProgramm?.post;
export interface Fund { art: 'bekannt' | 'geraten' | 'microsoft' | 'unbekannt'; vorlage?: { imap: Konto['imap']; smtp: Konto['smtp']; dav?: Konto['dav']; hilfe?: { text: string; link: string } } }
export class PostFehler extends Error { constructor(public code: string) { super(WORTE[code] ?? WORTE.netz!); } }
const WORTE: Record<string, string> = { anmeldung: 'Adresse oder Passwort stimmen nicht. Manche Anbieter verlangen ein eigenes Passwort für Programme.', zertifikat: 'Der Mailserver kann nicht beweisen, dass er echt ist. ORDO verbindet sich deshalb nicht.', adresse: 'Diesen Mailserver gibt es nicht. Prüf die Angaben.', netz: 'Der Anbieter ist gerade nicht erreichbar. Prüf deine Internetverbindung.', abgelehnt: 'Der Anbieter hat den Brief abgelehnt. Prüf die Adresse.', empfaenger: 'Diese Mailadresse stimmt nicht.', weg: 'Das gibt es beim Anbieter nicht mehr.' };
const ruf = async <T>(was: string, ...args: unknown[]): Promise<T> => { const f = window.ordoProgramm?.post; if (!f) throw new PostFehler('netz'); const r = await f(was, args); if (r.fehler) throw new PostFehler(r.fehler); return r.wert as T; };
/** Nur was die Verbindung braucht, nie der ganze Eintrag */
const zugang = (k: Omit<Konto, 'id' | 'k' | 'created'>) => ({ mail: k.mail, benutzer: k.benutzer, passwort: k.passwort, name: k.name, imap: k.imap, smtp: k.smtp, dav: k.dav, ics: k.ics });

export interface Mensch { key: string; name: string; kontakt?: Contact; mail?: string; letzte: number; neu: number; vorschau: string }
export class Post {
  onChange: () => void = () => {}; laeuft = false; private uhr = 0; private aus = false;
  constructor(private store: Store) {}
  konten(): Konto[] { return this.store.all('konto').sort((a, b) => a.created - b.created); }
  mitPost(): Konto[] { return this.konten().filter((k) => k.imap); }
  erkenne(mail: string): Promise<Fund> { return ruf('erkenne', mail); }
  /** Verbinden: erst prüfen, dann merken, dann holen */
  async verbinde(k: Omit<Konto, 'id' | 'k' | 'created'>): Promise<number> { const n = k.imap ? (await ruf<{ briefe: number }>('pruefe', zugang(k))).briefe : (await ruf<unknown[]>('kalender', zugang(k))).length; const alt = this.konten().find((x) => x.mail === k.mail && !!x.imap === !!k.imap && x.ics === k.ics); this.store.quiet({ ...k, k: 'konto', id: alt?.id ?? newId(), created: alt?.created ?? Date.now(), ...(alt?.stand ? { stand: alt.stand } : {}) }); void this.hole(); return n; }
  trenne(id: Id): void { this.store.still([], [...this.store.all('brief').filter((b) => b.konto === id).map((b) => b.id), ...this.store.all('event').filter((e) => e.konto === id).map((e) => e.id), id]); this.onChange(); }

  start(): void { this.aus = false; void this.hole(); this.uhr = window.setInterval(() => void this.hole(), 180_000); }
  stop(): void { this.aus = true; clearInterval(this.uhr); }
  async hole(): Promise<void> {
    if (this.laeuft || this.aus || !POST_DA()) return; this.laeuft = true; this.onChange();
    try { await Promise.all(this.konten().map((k) => this.eins(k))); } finally { this.laeuft = false; if (!this.aus) this.onChange(); }
  }
  private async eins(k: Konto): Promise<void> {
    let fehler: string | undefined, stand = k.stand;
    try {
      if (k.imap) {
        const r = await ruf<{ briefe: (Omit<Brief, 'id' | 'k' | 'created' | 'konto'> & { wann: number })[]; stand: NonNullable<Konto['stand']>; ungelesen: number[] | null }>('hole', zugang(k), k.stand ?? {}); if (this.aus) return;
        const da = new Map(this.store.all('brief').filter((b) => b.konto === k.id).map((b) => [b.ordner + b.mid, b]));
        const dazu: Entity[] = []; for (const { wann, ...b } of r.briefe) { const alt = da.get(b.ordner + b.mid), e = pruefe({ ...b, k: 'brief', id: alt?.id ?? newId(), created: wann, konto: k.id, neu: alt ? alt.neu && b.neu : b.neu }); if (e) dazu.push(e); } this.store.still(dazu);
        if (r.ungelesen) { const u = new Set(r.ungelesen); for (const b of this.store.all('brief')) if (b.konto === k.id && b.ordner === 'ein' && b.neu && b.uid && !u.has(b.uid)) this.store.quiet({ ...b, neu: false }); } // anderswo gelesen
        stand = { ...k.stand, ...r.stand };
      }
      if (k.ics || k.dav?.kalender) {
        const t = await ruf<{ fern: string; titel: string; tag: string; zeit?: string; min: number; ort?: string; notiz?: string }[]>('kalender', zugang(k)); if (this.aus) return; const alt = new Map(this.store.all('event').filter((e) => e.konto === k.id).map((e) => [e.fern!, e])), neu = new Set(t.map((x) => x.fern));
        const dazu: Entity[] = []; for (const x of t) { const a = alt.get(x.fern), e = pruefe({ k: 'event', id: a?.id ?? newId(), created: a?.created ?? Date.now(), title: x.titel, day: x.tag, time: x.zeit, mins: x.min, place: x.ort, note: x.notiz, ...(a?.with ? { with: a.with } : {}), konto: k.id, fern: x.fern }); if (e && JSON.stringify(pruefe(a)) !== JSON.stringify(e)) dazu.push(e); }
        this.store.still(dazu, [...alt].filter(([f]) => !neu.has(f)).map(([, e]) => e.id));
      }
      if (k.dav?.kontakte && !k.stand?.kontakte) { const v = parseVcards(await ruf<string>('kontakte', zugang(k))), da = new Set(this.store.all('contact').flatMap((c) => [c.name.toLowerCase(), (c.email ?? '').toLowerCase()])); if (this.aus) return; for (const c of v) if (!da.has(c.name.toLowerCase()) && !(c.email && da.has(c.email.toLowerCase()))) { const e = pruefe({ ...c, k: 'contact', id: newId(), created: Date.now() }); if (e) this.store.quiet(e); } stand = { ...stand, kontakte: { gueltig: 'da', uid: 1 } }; }
    } catch (e) { fehler = e instanceof PostFehler ? e.code : 'netz'; }
    if (this.aus || !this.store.get(k.id, 'konto')) return; const { fehler: _f, ...ohne } = k; this.store.quiet({ ...ohne, ...(stand ? { stand } : {}), ...(fehler ? { fehler } : {}) });
  }

  /* ---------- Menschen statt Postfächer ---------- */
  private eigene(): Set<string> { return new Set(this.konten().map((k) => k.mail.toLowerCase())); }
  gegenueber(b: Brief): Adresse { if (b.ordner === 'ein') return b.von; const e = this.eigene(); return b.an.find((a) => !e.has(a.a)) ?? b.an[0] ?? { n: '', a: '' }; }
  private index(): Map<string, Contact> { return new Map(this.store.all('contact').filter((c) => c.email).map((c) => [c.email!.trim().toLowerCase(), c])); }
  menschen(): { leute: Mensch[]; rund: Brief[] } {
    const wer = this.index(), m = new Map<string, Mensch>(), rund: Brief[] = [];
    for (const b of this.store.all('brief')) { const g = this.gegenueber(b), c = wer.get(g.a); if (b.rund && !c) { rund.push(b); continue; } if (!g.a) continue; const key = c?.id ?? g.a, x = m.get(key) ?? { key, name: c?.name || g.n || g.a, ...(c ? { kontakt: c } : {}), mail: g.a, letzte: 0, neu: 0, vorschau: '' }; if (!c && g.n && x.name === x.mail) x.name = g.n; if (b.neu) x.neu++; if (b.created > x.letzte) { x.letzte = b.created; x.vorschau = b.betreff || b.text.slice(0, 80); } m.set(key, x); }
    return { leute: [...m.values()].sort((a, b) => b.letzte - a.letzte), rund: rund.sort((a, b) => b.created - a.created) };
  }
  ungelesen(): number { return this.menschen().leute.reduce((n, m) => n + m.neu, 0); }
  verlauf(key: string): Brief[] { const c = this.store.get(key, 'contact'), a = c ? (c.email ?? '').trim().toLowerCase() : key; return a ? this.store.all('brief').filter((b) => this.gegenueber(b).a === a).sort((x, y) => x.created - y.created) : []; }
  /** Das richtige Konto: worüber ihr zuletzt geschrieben habt, sonst das erste */
  kontoFuer(key: string): Konto | undefined { const ks = this.mitPost(), l = this.verlauf(key).at(-1); return ks.find((k) => k.id === l?.konto) ?? ks[0]; }
  lies(bs: Brief[]): void { const neu = bs.filter((b) => b.neu); if (!neu.length) return; this.store.still(neu.map((b) => ({ ...b, neu: false }))); for (const k of this.mitPost()) { const u = neu.filter((b) => b.konto === k.id && b.uid).map((b) => b.uid); if (u.length) ruf('gelesen', zugang(k), u).catch(() => {}); } this.onChange(); }
  async sende(k: Konto, an: Adresse, betreff: string, text: string, auf?: Brief): Promise<void> {
    const r = await ruf<{ mid: string }>('sende', zugang(k), { an: [an], betreff, text, ...(auf ? { antwortAuf: auf.mid, bezug: auf.bezug } : {}) });
    const e = pruefe({ k: 'brief', id: newId(), created: Date.now(), konto: k.id, ordner: 'aus', uid: 0, mid: r.mid, bezug: auf ? [...auf.bezug, auf.mid] : [], von: { n: k.name, a: k.mail }, an: [an], kopie: [], betreff, text, neu: false, rund: false, anh: [] }); if (e) this.store.quiet(e); this.onChange();
  }
  async kontakteHin(k: Konto, l: { id: Id; text: string }[]): Promise<{ neu: number; alt: number }> { return ruf('kontakteHin', zugang(k), l); }
  async anhang(b: Brief, nr: number): Promise<boolean> { const k = this.store.get(b.konto, 'konto'); if (!k) throw new PostFehler('weg'); return ruf('anhang', zugang(k), b.ordner, b.uid, nr); }
}
