/* Zeit-Parser: liest Tage, Uhrzeiten, Dauer, Zeiträume, Wiederholungen und Verschiebungen aus deutschen Wörtern.
   Arbeitet auf Tokens, nicht mit Suchmustern über den ganzen Satz. Was er nicht verbraucht, bleibt in `rest`.
   Regeln, die man wissen muss (und die die Antwort immer ausschreibt):
   – „um 3“ heißt 15 Uhr (1–6 ohne weitere Angabe = nachmittags); „6:30“ und „06:00“ gelten, wie geschrieben.
   – Ein Wochentag meint den nächsten nach heute; „nächsten Mittwoch“ ebenso. „nächste Woche Mittwoch“ = Kalenderwoche danach. */
import type { Day, Repeat, Time } from '../web/src/core/model.js';
import { addDays, addMonths, dayOf, daysBetween, lastOfMonth, minutesOf, timeFrom, weekday, weekStart } from '../web/src/core/calendar.js';
import { abstand, key, tokens, W, type Tok } from './text.js';

export type Teil = 'frueh' | 'vormittag' | 'mittag' | 'nachmittag' | 'abend' | 'nacht';
export interface Zeit {
  day?: Day;
  bis?: Day;                                        // letzter Tag, wenn ein Zeitraum gemeint ist
  time?: Time; ende?: Time; mins?: number;
  teil?: Teil;                                      // Tageszeit ohne Uhrzeit
  ganz?: boolean;                                   // ganztägig
  halbtag?: boolean;                                // Uhrzeit ohne Vor-/Nachmittag gesagt („um acht“)
  wt?: number;                                      // bloßer Wochentag („auf Donnerstag“)
  ab?: boolean;                                     // „ab 14 Uhr“
  repeat?: Repeat;
  schub?: { tage?: number; monate?: number; minuten?: number; zeichen?: 1 | -1 }; // „eine Stunde später“, „um zwei Tage“
  zweite?: boolean;                                 // noch eine Uhrzeit im Satz, die hier nicht hineinpasst
  unmoeglich?: string;                              // verstanden, aber im Kalender nicht darstellbar
  unklar?: string;                                  // Datum, das es nicht gibt
  rest: Tok[];
  fund: boolean;                                    // irgendetwas Zeitliches gefunden
}

/* ---------- Wörterbuch ---------- */
const m = <V,>(o: Record<string, V>) => new Map(Object.entries(o).flatMap(([k, v]) => k.split(' ').map((x) => [key(x), v] as const)));
const TAG = m<number>({ sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, 'samstag sonnabend': 6 });
const TAGKURZ = m<number>({ so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6 });
const MONAT = m<number>({ 'januar jänner jan': 1, 'februar feb feber': 2, 'märz mrz': 3, 'april apr': 4, mai: 5, 'juni jun juno': 6, 'juli jul': 7, 'august aug': 8, 'september sep sept': 9, 'oktober okt': 10, 'november nov': 11, 'dezember dez': 12 });
const REL = m<number>({ 'heute heut heuet huete': 0, 'morgen morgn mrogen moregn morgne': 1, 'übermorgen': 2, 'überübermorgen': 3, 'gestern': -1, 'vorgestern': -2 });
const TEIL = m<Teil>({ 'früh morgens frühmorgens': 'frueh', 'vormittag vormittags': 'vormittag', 'mittag mittags': 'mittag', 'nachmittag nachmittags': 'nachmittag', 'abend abends': 'abend', 'nacht nachts': 'nacht' });
export const TEIL_ZEIT: Record<Teil, Time> = { frueh: '08:00', vormittag: '10:00', mittag: '12:00', nachmittag: '15:00', abend: '19:00', nacht: '22:00' };
export const TEIL_SPANNE: Record<Teil, [Time, Time]> = { frueh: ['05:00', '10:00'], vormittag: ['08:00', '12:00'], mittag: ['11:30', '14:00'], nachmittag: ['12:00', '18:00'], abend: ['17:00', '23:59'], nacht: ['20:00', '23:59'] };
const FESTTAG = m<string>({ heiligabend: '12-24', silvester: '12-31', neujahr: '01-01', nikolaus: '12-06' });

const EINER = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const ZAHL = new Map<string, number>(), ORD = new Map<string, number>();
for (let n = 0; n < 60; n++) {
  const z = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig'][Math.floor(n / 10)]!;
  const w = n < 20 ? EINER[n]! : n % 10 ? EINER[n % 10]! + 'und' + z : z;
  ZAHL.set(key(w), n);
  if (n && n < 32) { const o = ({ 1: 'ers', 3: 'drit', 7: 'sieb', 8: 'ach' } as Record<number, string>)[n] ?? w + (n < 20 ? '' : 's'); for (const e of ['te', 'ten', 'ter', 'tes', 'tem']) ORD.set(key(o + e), n); }
}
ZAHL.set(key('eins'), 1); ZAHL.set(key('zwo'), 2);
const EIN = W('ein eine einen einer einem');
const EINHEIT = m<'min' | 'h' | 'tag' | 'woche' | 'monat' | 'jahr'>({ 'minute minuten min mins minütchen': 'min', 'stunde stunden std h stündchen': 'h', 'tag tage tagen': 'tag', 'woche wochen': 'woche', 'monat monate monaten': 'monat', 'jahr jahre jahren': 'jahr' });
/** Danach ist eine Zahl keine Uhrzeit: „um 5 Euro“ */
const KEINEUHR = W('euro prozent personen leute leuten grad kilo km kilometer meter stück kisten flaschen eier tage tagen wochen monate monaten jahre jahren stunden minuten min std h stunde minute % €');
const PRE_TAG = W('am an ab zum den dem vom für in im der die das diesen diesem dann schon erst seit');
const PRE_UHR = W('um gegen ab so ca circa etwa ungefähr für schon erst von zirka kurz');
const NAECHST = W('nächste nächsten nächster nächstes nächstem kommende kommenden kommender kommendes kommendem folgende folgenden');
const DIESE = W('diese diesen dieser dieses diesem'), LETZT = W('letzte letzten letzter letztes letztem vergangene vergangenen vorige vorigen');
const UEBERN = W('übernächste übernächsten übernächster übernächstes');
const JEDE = W('jeden jede jedes jeder jedem jed');
const TYPO = [...TAG.keys(), ...MONAT.keys()].filter((w) => w.length >= 6);
const KEINTIPP = W('montage sonntage samstage freitage');

type TagRef = { day: Day } | { wd: number; mod: 'n' | 'd' | 'l' | null };

export function zeit(eingabe: string | Tok[], jetzt: Date): Zeit {
  const T = typeof eingabe === 'string' ? tokens(eingabe) : eingabe, N = T.length;
  const heute = dayOf(jetzt), jetztMin = jetzt.getHours() * 60 + jetzt.getMinutes();
  const weg = new Array<boolean>(N).fill(false);
  const z: Zeit = { rest: [], fund: false };

  /* ---------- kleine Leser: liefern Verbrauch n und Wert ---------- */
  const w = (i: number) => T[i]?.t ?? '';
  const ist = (i: number, ...x: string[]) => { const t = w(i); return t !== '' && x.some((y) => key(y) === t); };
  const setze = (i: number, n: number) => { for (let j = i; j < i + n; j++) weg[j] = true; z.fund = true; };
  const davor = (i: number, menge: Set<string>, max = 3) => { let j = i - 1; while (max-- > 0 && j >= 0 && !weg[j] && menge.has(w(j))) weg[j--] = true; };
  const wort = (i: number, map: Map<string, number>) => {                       // mit Tippfehler-Nachsicht für lange Wörter
    const t = w(i); if (!t || T[i]!.art !== 'wort') return undefined;
    const g = map.get(t); if (g !== undefined) return g;
    if (t.length < 6 || KEINTIPP.has(t)) return undefined;
    const x = TYPO.find((k) => map.has(k) && abstand(t, k, 1) <= 1); return x === undefined ? undefined : map.get(x);
  };
  const zahl = (i: number, ein = false): number | undefined => {
    const t = T[i]; if (!t) return undefined;
    if (t.art === 'zahl') return Number(t.raw.replace(',', '.'));
    if (EIN.has(t.t) && !ein) return undefined;
    return EIN.has(t.t) ? 1 : t.art === 'wort' ? ZAHL.get(t.t) : undefined;
  };
  const ganzzahl = (i: number, ein = false) => { const n = zahl(i, ein); return n !== undefined && Number.isInteger(n) ? n : undefined; };
  const punkt = (i: number) => w(i) === '.' && T[i]!.a === T[i - 1]?.b;
  const gueltig = (y: number, mo: number, d: number): Day | null => { const p = (x: number) => String(x).padStart(2, '0'); if (mo < 1 || mo > 12 || d < 1) return null; const first = `${y}-${p(mo)}-01`; return d <= lastOfMonth(first) ? first.slice(0, 8) + p(d) : null; };
  const datum = (d: number, mo: number, y?: number): Day | undefined => {
    if (y !== undefined) { const r = gueltig(y < 100 ? 2000 + y : y, mo, d); if (!r) z.unklar = `${d}.${mo}.${y}`; return r ?? undefined; }
    const y0 = +heute.slice(0, 4);
    for (let k = 0; k < 9; k++) { const r = gueltig(y0 + k, mo, d); if (r && r >= heute) return r; if (!r && !(mo === 2 && d === 29)) break; }
    z.unklar = `${d}.${mo}.`; return undefined;
  };
  const jahrBei = (i: number) => { const t = T[i]; return t?.art === 'zahl' && /^20\d\d$/.test(t.raw) ? +t.raw : undefined; };

  /** Ein Tag ab Stelle i (ohne Verhältniswort davor) */
  function tagBei(i: number, cue: boolean): { n: number; r?: TagRef; teil?: Teil } | null {
    const t = T[i]; if (!t) return null;
    if (t.art === 'datum') {
      if (t.raw[4] === '-') { const r = gueltig(+t.raw.slice(0, 4), +t.raw.slice(5, 7), +t.raw.slice(8)); if (!r) { z.unklar = t.raw; return { n: 1 }; } return { n: 1, r: { day: r } }; }
      const [d, mo, y] = t.raw.split('.').map((x) => x.trim()); const r = datum(+d!, +mo!, y ? +y : jahrBei(i + 1));
      return { n: !y && jahrBei(i + 1) ? 2 : 1, r: r ? { day: r } : undefined };
    }
    if (t.art === 'uhr' && t.raw.includes('.') && cue && !ist(i + 1, 'uhr')) { const [d, mo] = t.raw.split('.'); if (+mo! >= 1 && +mo! <= 12 && +d! >= 1 && +d! <= 31) { const r = datum(+d!, +mo!); return { n: 1, r: r ? { day: r } : undefined }; } }
    if (t.art === 'zahl' || ORD.has(t.t)) {                                      // 24. Dezember · am 24. · am dritten April
      const num = t.art === 'zahl', d = num ? +t.raw : ORD.get(t.t)!; if (d < 1 || d > 31 || !Number.isInteger(d)) return null;
      const p = num && punkt(i + 1) ? 1 : 0, mo = wort(i + 1 + p, MONAT);
      if (mo && (p || !num || cue || !num)) { const y = jahrBei(i + 2 + p), r = datum(d, mo, y); return { n: 2 + p + (y ? 1 : 0), r: r ? { day: r } : undefined }; }
      if (mo && num) { const r = datum(d, mo, jahrBei(i + 2)); return { n: 2, r: r ? { day: r } : undefined }; }
      if (cue && (num ? p : true) && !TAG.has(w(i + 1))) {
        for (let k = 0; k < 12; k++) { const a = addMonths(heute.slice(0, 8) + '01', k), r = gueltig(+a.slice(0, 4), +a.slice(5, 7), d); if (r && r >= heute) return { n: 1 + p, r: { day: r } }; }
      }
      return null;
    }
    if (t.art !== 'wort') return null;
    if (REL.has(t.t)) {
      const d = REL.get(t.t)!;
      if (d === 1 && ist(i - 1, 'guten', 'gutn')) return null;
      if (d === 1 && ist(i - 1, 'am', 'jeden', 'der', 'den', 'diesen')) return null;       // „am Morgen“ ist eine Tageszeit
      if (d === 0 && ist(i + 1, 'morgen')) return { n: 2, r: { day: heute }, teil: 'frueh' };
      return { n: 1, r: { day: addDays(heute, d) } };
    }
    if (t.t === 'uber' && ist(i + 1, 'morgen')) return { n: 2, r: { day: addDays(heute, 2) } };
    if (FESTTAG.has(t.t) && (cue || i === 0) && !(i === 0 && N > 1 && wortInfinitiv(N - 1))) { const [mo, d] = FESTTAG.get(t.t)!.split('-'); const r = datum(+d!, +mo!); return r ? { n: 1, r: { day: r } } : null; }
    let j = i, mod: 'n' | 'd' | 'l' | null = null, plusWoche = 0;
    if (NAECHST.has(t.t)) { mod = 'n'; j++; } else if (DIESE.has(t.t)) { mod = 'd'; j++; } else if (LETZT.has(t.t)) { mod = 'l'; j++; } else if (UEBERN.has(t.t)) { mod = 'n'; plusWoche = 7; j++; }
    let wd = wort(j, TAG), teil: Teil | undefined;
    if (wd === undefined && T[j]?.art === 'wort') for (const [k, v] of TAG) if (w(j).startsWith(k) && w(j) !== k) { const s = w(j).slice(k.length); teil = s === 'morgen' ? 'frueh' : TEIL.get(s); if (teil) { wd = v; break; } } // Freitagabend
    if (wd === undefined && TAGKURZ.has(w(j)) && w(j) !== 'do' && T[j]!.raw.length === 2) {
      const f = T[j + 1], naechst = f && (f.art === 'uhr' || f.art === 'datum' || ist(j + 1, 'um') || (f.art === 'zahl' && (ist(j + 2, 'uhr') || w(j + 2) === '.')) || TEIL.has(f.t));
      if (ist(j - 1, 'am', 'jeden', 'bis', 'auf', 'ab') || mod || (naechst && w(j) !== 'so')) wd = TAGKURZ.get(w(j));
    }
    if (wd === undefined && w(j) === 'do' && T[j]!.raw.length === 2 && (ist(j - 1, 'am', 'jeden', 'bis', 'auf') || mod || T[j + 1]?.art === 'uhr' || ist(j + 1, 'um') || ist(j + 2, 'uhr'))) wd = 4;
    if (wd === undefined) return null;
    if (plusWoche) return { n: j + 1 - i, r: { day: addDays(naechsterWT(wd), 7) }, teil };
    return { n: j + 1 - i, r: { wd, mod }, teil };
  }
  const naechsterWT = (wd: number, ab = addDays(heute, 1)): Day => addDays(ab, (wd - weekday(ab) + 7) % 7);
  const wortInfinitiv = (i: number) => /(?:en|ern|eln)$/.test(w(i)) && T[i]!.raw[0] === T[i]!.raw[0]!.toLowerCase();

  /** Uhrzeit ab Stelle i; cue = davor steht „um“, „von“, „ab“ … */
  interface Uhr { n: number; min: number; genau: boolean }
  function uhrBei(i: number, cue: boolean): Uhr | null {
    const t = T[i]; if (!t) return null;
    if (t.art === 'uhr') {
      const [h, mi] = t.raw.split(/[:.]/), uhr = ist(i + 1, 'uhr', 'h'); if (+h! > 24 || +mi! > 59 || (+h! === 24 && +mi!)) return null;
      if (t.raw.includes('.') && !cue && !uhr) return null;
      return { n: uhr ? 2 : 1, min: (+h! % 24) * 60 + +mi!, genau: h!.length === 2 || +h! >= 6 || +h! === 0 };
    }
    const stunde = (j: number) => { const h = ganzzahl(j, ist(j + 1, 'uhr')); return h !== undefined && h >= 0 && h <= 24 ? h : undefined; };
    const spaetUhr = (j: number) => (ist(j, 'uhr') ? 1 : 0);
    if (ist(i, 'halb', 'viertel', 'dreiviertel')) {                                    // halb drei · viertel nach drei · dreiviertel vier
      const vn = ist(i, 'viertel') ? (ist(i + 1, 'nach') ? 15 : ist(i + 1, 'vor') ? -15 : 0) : 0;
      const j = vn ? i + 2 : i + 1, h = stunde(j); if (h === undefined || h > 24) return null;
      if (KEINEUHR.has(w(j + 1))) return null;
      const min = vn ? h * 60 + vn : h * 60 - (ist(i, 'halb') ? 30 : ist(i, 'viertel') ? 45 : 15);
      return { n: j + 1 - i + spaetUhr(j + 1), min: (min + 1440) % 1440, genau: h > 12 };
    }
    const n = stunde(i); if (n === undefined) { const mi = ganzzahl(i); if (mi === undefined || mi > 59) return null; }
    { // fünf nach halb drei · zehn vor vier
      const mi = ganzzahl(i), k = ist(i + 1, 'minuten', 'min') ? i + 2 : i + 1;
      if (mi && mi < 60 && ist(k, 'vor', 'nach')) {
        const s = ist(k, 'vor') ? -1 : 1, halb = ist(k + 1, 'halb'), j = halb ? k + 2 : k + 1, h = stunde(j);
        if (h !== undefined && !KEINEUHR.has(w(j + 1)) && (halb || cue || mi % 5 === 0)) return { n: j + 1 - i + spaetUhr(j + 1), min: (h * 60 - (halb ? 30 : 0) + s * mi + 1440) % 1440, genau: h > 12 };
      }
    }
    if (n === undefined) return null;
    if (ist(i + 1, 'uhr')) {
      const mi = ganzzahl(i + 2), minuten = mi !== undefined && mi < 60 && mi >= 1 && (mi >= 10 || T[i + 2]!.raw[0] === '0') && !KEINEUHR.has(w(i + 3)) && w(i + 3) !== '.' ? mi : undefined;
      return { n: minuten === undefined ? 2 : 3, min: ((n % 24) * 60 + (minuten ?? 0)) % 1440, genau: n > 6 || n === 0 || T[i]!.raw.length === 2 && T[i]!.raw[0] === '0' };
    }
    if (!cue || KEINEUHR.has(w(i + 1)) || EINHEIT.has(w(i + 1)) || (T[i]!.art === 'zahl' && punkt(i + 1) && i + 2 < N) || (T[i]!.raw.length > 2 && T[i]!.art === 'zahl')) return null;
    return { n: 1, min: (n % 24) * 60, genau: n > 12 || n === 0 || (T[i]!.raw.length === 2 && T[i]!.raw[0] === '0') };
  }
  /** Dauer in Minuten */
  function dauerBei(i: number): { n: number; min: number } | null {
    const e = (j: number) => EINHEIT.get(w(j));
    const a = EIN.has(w(i)) ? 1 : 0;
    const fest = (j: number): { n: number; min: number } | null => {
      if (ist(j, 'halbe', 'halben', 'halbes') && e(j + 1) === 'h') return { n: 2, min: 30 };
      if (ist(j, 'viertelstunde', 'viertelstündchen')) return { n: 1, min: 15 }; if (ist(j, 'dreiviertelstunde')) return { n: 1, min: 45 };
      if (ist(j, 'dreiviertel') && e(j + 1) === 'h') return { n: 2, min: 45 };
      if (ist(j, 'viertel') && e(j + 1) === 'h') return { n: 2, min: 15 };
      if (ist(j, 'anderthalb', 'eineinhalb', 'einundhalb') && e(j + 1) === 'h') return { n: 2, min: 90 };
      if (ist(j, 'zweieinhalb') && e(j + 1) === 'h') return { n: 2, min: 150 };
      if (ist(j, 'dreieinhalb') && e(j + 1) === 'h') return { n: 2, min: 210 };
      return null;
    };
    const f = fest(i + a) ?? (a ? fest(i) : null); if (f) return { n: f.n + (fest(i + a) ? a : 0), min: f.min };
    const n = zahl(i, true), u = n !== undefined ? e(i + 1) : undefined; if (n === undefined || (u !== 'h' && u !== 'min')) return null;
    if (u === 'min') return { n: 2, min: Math.round(n) };
    const k = ist(i + 2, 'und') ? i + 3 : i + 2, mi = ganzzahl(k), halbe = ist(k, 'halbe') || (ist(k, 'eine') && ist(k + 1, 'halbe'));
    if (mi !== undefined && (e(k + 1) === 'min' || (k === i + 2 && mi % 5 === 0 && mi < 60 && mi && !ist(k + 1, 'uhr') && T[k]!.art === 'wort'))) return { n: k + (e(k + 1) === 'min' ? 2 : 1) - i, min: n * 60 + mi };
    if (halbe && ist(i + 2, 'und')) return { n: k + (ist(k, 'eine') ? 2 : 1) - i, min: n * 60 + 30 };
    return { n: 2, min: Math.round(n * 60) };
  }
  /** Spanne in Tagen oder Monaten: „zwei Wochen“ */
  function spanneBei(i: number): { n: number; tage?: number; monate?: number } | null {
    const n = ganzzahl(i, true), u = EINHEIT.get(w(i + 1)); if (n === undefined || !u) return null;
    return u === 'tag' ? { n: 2, tage: n } : u === 'woche' ? { n: 2, tage: 7 * n } : u === 'monat' ? { n: 2, monate: n } : u === 'jahr' ? { n: 2, monate: 12 * n } : null;
  }
  /** „später“, „nach hinten“, „früher“, „nach vorne“: Richtung einer Verschiebung */
  function richtung(i: number): { n: number; s: 1 | -1 } | null {
    if (ist(i, 'später')) return { n: 1, s: 1 }; if (ist(i, 'früher', 'eher')) return { n: 1, s: -1 };
    if (ist(i, 'nach') && ist(i + 1, 'hinten')) return { n: 2, s: 1 }; if (ist(i, 'nach') && ist(i + 1, 'vorne', 'vorn')) return { n: 2, s: -1 };
    if (ist(i, 'vor') && i === N - 1) return { n: 1, s: -1 };
    return null;
  }

  /* ---------- Gesammelt wird erst, gerechnet am Ende ---------- */
  let tag: TagRef | undefined, tag2: TagRef | undefined, woche: number | undefined, plusT = 0, plusM = 0, plus = false;
  let uhr: Uhr | undefined, uhr2: Uhr | undefined, rel: number | undefined, wdh: { unit: Repeat['unit']; every: number; weekdays?: number[] } | undefined;
  const wtListe: number[] = [];
  const nimmTag = (i: number, x: { n: number; r?: TagRef; teil?: Teil }) => { setze(i, x.n); davor(i, PRE_TAG); if (x.r) tag = x.r; if (x.teil) z.teil = x.teil; };

  /* 1. Wiederholung zuerst, sie enthält Tage und Zahlen */
  for (let i = 0; i < N; i++) {
    if (weg[i]) continue;
    const t = w(i);
    const einfach = ({ taglich: ['day', 1], wochentlich: ['week', 1], monatlich: ['month', 1], jahrlich: ['month', 12], vierteljahrlich: ['month', 3], quartalsweise: ['month', 3], halbjahrlich: ['month', 6], zweiwochentlich: ['week', 2], '14-tagig': ['week', 2] } as Record<string, [Repeat['unit'], number]>)[t];
    if (einfach) { wdh = { unit: einfach[0], every: einfach[1] }; setze(i, 1); continue; }
    if (ist(i, 'werktags', 'wochentags') || (ist(i, 'unter') && ist(i + 1, 'der') && ist(i + 2, 'woche'))) { wdh = { unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] }; setze(i, t === 'unter' ? 3 : 1); continue; }
    if (t.endsWith('s') && TAG.has(t.slice(0, -1)) && !NAECHST.has(w(i - 1)) && T[i]!.raw[0] === T[i]!.raw[0]!.toLowerCase() || (t.endsWith('s') && TAG.has(t.slice(0, -1)) && !ist(i - 1, 'des', 'dieses', 'nächsten', 'kommenden'))) {
      wtListe.push(TAG.get(t.slice(0, -1))!); wdh ??= { unit: 'week', every: 1 }; setze(i, 1); if (ist(i - 1, 'immer')) weg[i - 1] = true;
      if (ist(i + 1, 'und', ',') && w(i + 2).endsWith('s') && TAG.has(w(i + 2).slice(0, -1))) weg[i + 1] = true; continue;
    }
    if (JEDE.has(t)) {
      let j = i + 1, every = 1;
      if (ORD.has(w(j)) || (T[j]?.art === 'zahl' && punkt(j + 1))) { every = ORD.get(w(j)) ?? +T[j]!.raw; j += T[j]!.art === 'zahl' ? 2 : 1; }
      const wd = wort(j, TAG) ?? (T[j]?.raw.length === 2 ? TAGKURZ.get(w(j)) : undefined), u = EINHEIT.get(w(j));
      if (wd !== undefined) {
        const list = [wd]; let e = j + 1;
        for (;;) { const k = ist(e, 'und', ',', '+') ? e + 1 : -1, x = k > 0 ? wort(k, TAG) ?? (JEDE.has(w(k)) ? wort(k + 1, TAG) : undefined) : undefined; if (x === undefined) break; list.push(x); e = JEDE.has(w(k)) ? k + 2 : k + 1; }
        if ((every === 1 && ORD.has(w(i + 1)) || every > 1) && ist(e, 'im') && ist(e + 1, 'monat')) { z.unmoeglich = 'einen bestimmten Wochentag im Monat (etwa „jeden ersten Montag“)'; setze(i, e + 2 - i); continue; }
        if (every === 1 && ORD.has(w(i + 1))) { z.unmoeglich = 'einen bestimmten Wochentag im Monat (etwa „jeden ersten Montag“)'; setze(i, e - i); continue; }
        wdh = { unit: 'week', every }; wtListe.push(...list); setze(i, e - i); continue;
      }
      if (u) {
        if (u === 'tag') wdh = { unit: 'day', every }; else if (u === 'woche') wdh = { unit: 'week', every }; else if (u === 'monat') wdh = { unit: 'month', every }; else if (u === 'jahr') wdh = { unit: 'month', every: 12 * every }; else continue;
        setze(i, j + 1 - i); davor(i, W('am in'), 1); continue;
      }
      if (ist(j, 'morgen') || TEIL.has(w(j))) { wdh = { unit: 'day', every }; z.teil = ist(j, 'morgen') ? 'frueh' : TEIL.get(w(j)); setze(i, j + 1 - i); continue; }
      if (ist(j, 'werktag', 'arbeitstag')) { wdh = { unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] }; setze(i, j + 1 - i); continue; }
      if (ist(j, 'quartal')) { wdh = { unit: 'month', every: 3 }; setze(i, j + 1 - i); continue; }
      if (ist(j, 'wochenende')) { wdh = { unit: 'week', every: 1, weekdays: [6, 0] }; setze(i, j + 1 - i); continue; }
    }
    if (ist(i, 'alle')) {
      const s = spanneBei(i + 1);
      if (s && s.tage) { wdh = s.tage % 7 === 0 ? { unit: 'week', every: s.tage / 7 } : { unit: 'day', every: s.tage }; setze(i, 1 + s.n); continue; }
      if (s && s.monate) { wdh = { unit: 'month', every: s.monate }; setze(i, 1 + s.n); continue; }
    }
  }

  /* 2. Der Rest von links nach rechts */
  for (let i = 0; i < N; i++) {
    if (weg[i]) continue;
    const vor = i ? w(i - 1) : '', cueTag = PRE_TAG.has(vor) || ist(i - 1, 'bis', 'auf', 'nach', 'vor') || (i > 0 && wort(i - 1, TAG) !== undefined) || (ist(i - 1, ',') && wort(i - 2, TAG) !== undefined);

    /* Zeitraum: von Montag bis Mittwoch · vom 1. bis 14. August · bis Freitag */
    if (ist(i, 'bis') || (ist(i, '-', '–') && tag && i && weg[i - 1])) {
      let j = i + 1; while (ist(j, 'zum', 'einschließlich', 'zu', 'ende', 'dem') && !ist(j, 'ende')) j++;
      if (ist(j, 'ende', 'anfang', 'mitte')) { const e = endeBei(j); if (e) { tag2 = { day: e.day }; setze(i, j + e.n - i); continue; } }
      const x = tagBei(j, true);
      if (x && !uhrBei(j, false)) { if (x.r) tag2 = x.r; setze(i, j + x.n - i); continue; }
      if (ist(i, 'bis')) { const u = uhrBei(i + 1 + (ist(i + 1, 'um') ? 1 : 0), true); if (u) { uhr2 = u; setze(i, 1 + (ist(i + 1, 'um') ? 1 : 0) + u.n); continue; } }
    }
    /* vom 1. bis 14. August: der erste Tag hat keinen Monat */
    if (T[i]!.art === 'zahl' && punkt(i + 1) && (ist(i + 2, 'bis', '-', '–') || (ist(i + 2, 'bis') && ist(i + 3, 'zum')))) {
      const j = ist(i + 3, 'zum') ? i + 4 : i + 3, x = tagBei(j, true);
      if (x?.r && 'day' in x.r) { const e = x.r.day; let a = gueltig(+e.slice(0, 4), +e.slice(5, 7), +T[i]!.raw); if (a && a > e) a = addMonths(a, -1); if (a) { tag = { day: a }; tag2 = x.r; setze(i, j + x.n - i); davor(i, PRE_TAG); continue; } }
    }
    /* Ende der Woche · Ende März · nächste Woche · Wochenende · im März */
    if (ist(i, 'ende', 'anfang', 'mitte')) { const e = endeBei(i); if (e) { tag = { day: e.day }; setze(i, e.n); davor(i, W('bis zu zum am'), 1); continue; } }
    {
      const mod = NAECHST.has(w(i)) ? 1 : DIESE.has(w(i)) ? 0 : LETZT.has(w(i)) ? -1 : UEBERN.has(w(i)) ? 2 : undefined;
      if (mod !== undefined && ist(i + 1, 'woche')) { woche = mod; setze(i, 2); davor(i, PRE_TAG); continue; }
      if (mod !== undefined && ist(i + 1, 'monat')) { const a = addMonths(heute.slice(0, 8) + '01', mod); tag = { day: mod ? a : heute }; tag2 = { day: addDays(addMonths(a, 1), -1) }; setze(i, 2); davor(i, PRE_TAG); continue; }
      if (mod !== undefined && ist(i + 1, 'wochenende') || ist(i, 'wochenende')) { const sa = addDays(weekStart(heute), 5 + 7 * Math.max(0, mod === 1 && weekday(heute) % 6 !== 0 ? 1 : mod === 2 ? 2 : mod === 1 ? 1 : 0)); tag = { day: sa < heute ? heute : sa }; tag2 = { day: addDays(sa, 1) }; setze(i, mod !== undefined ? 2 : 1); davor(i, PRE_TAG); continue; }
      const mo = (ist(i - 1, 'im') || (ist(i - 1, 'in') && MONAT.has(w(i)))) ? wort(i, MONAT) : undefined;
      if (mo) { const y = jahrBei(i + 1), a = `${y ?? +heute.slice(0, 4) + (mo < +heute.slice(5, 7) ? 1 : 0)}-${String(mo).padStart(2, '0')}-01`; tag = { day: a < heute && a.slice(0, 7) === heute.slice(0, 7) ? heute : a }; tag2 = { day: addDays(addMonths(a, 1), -1) }; setze(i, y ? 2 : 1); davor(i, PRE_TAG); continue; }
      if (ist(i, 'der') && ist(i + 1, 'woche') && ist(i - 1, 'in')) { woche = 0; setze(i, 2); weg[i - 1] = true; continue; }
    }
    /* in zwei Wochen · in einer halben Stunde · zwei Tage später · um eine Stunde · für 90 Minuten */
    const inn = ist(i - 1, 'in') && !weg[i - 1], um = ist(i - 1, 'um') && !weg[i - 1], sp = spanneBei(i), da = sp ? null : dauerBei(i);
    if (sp) {
      const r = richtung(i + sp.n);
      if (r || um) { z.schub = { tage: sp.tage, monate: sp.monate, zeichen: r?.s }; setze(i, sp.n + (r?.n ?? 0)); if (um) weg[i - 1] = true; continue; }
      if (inn) { plus = true; plusT += sp.tage ?? 0; plusM += sp.monate ?? 0; setze(i, sp.n); weg[i - 1] = true; continue; }
      if (ist(i - 1, 'vor') && !weg[i - 1]) { tag = { day: sp.monate ? addMonths(heute, -sp.monate) : addDays(heute, -sp.tage!) }; setze(i, sp.n); weg[i - 1] = true; continue; }
      if (ist(i - 1, 'für', 'nächsten', 'nächste') || ist(i + sp.n, 'lang')) { tag2 ??= sp.tage ? { day: '+' + (sp.tage - 1) } : undefined; setze(i, sp.n + (ist(i + sp.n, 'lang') ? 1 : 0)); davor(i, W('für die nächsten nächste'), 3); continue; }
    }
    if (da) {
      const r = richtung(i + da.n);
      if (inn && !r) { rel = da.min; setze(i, da.n); weg[i - 1] = true; continue; }
      if (r || um) { z.schub = { minuten: da.min, zeichen: r?.s }; setze(i, da.n + (r?.n ?? 0)); if (um) weg[i - 1] = true; continue; }
      if (ist(i + da.n, 'vorher', 'vor', 'nach')) continue;
      z.mins = da.min; setze(i, da.n + (ist(i + da.n, 'lang', 'lange') ? 1 : 0)); davor(i, W('für dauer dauert von : circa ca etwa ungefähr'), 3); continue;
    }
    if ((ist(i, 'ganztägig', 'ganztags') || (ist(i, 'ganzen') && ist(i + 1, 'tag')))) { z.ganz = true; setze(i, w(i) === key('ganzen') ? 2 : 1); davor(i, W('den als'), 1); continue; }

    /* Uhrzeit: von 14 bis 15:30 · 14-16 Uhr · zwischen 2 und 4 · um halb drei · 15 Uhr */
    {
      const zw = ist(i - 1, 'zwischen'), von = ist(i - 1, 'von'), cue = !weg[i - 1] && (zw || von || PRE_UHR.has(vor) || (ist(i - 1, 'auf', 'nach', 'vor') && !ist(i - 2, 'liste')));
      const a = uhrBei(i, true), datumDa = tagBei(i, cueTag);
      if (a && !(datumDa && (T[i]!.art === 'datum' || (T[i]!.art === 'zahl' && punkt(i + 1)) || datumDa.n > 1))) {
        const j = i + a.n, trenn = ist(j, 'bis', '-', '–') || (zw && ist(j, 'und')), b = trenn ? uhrBei(j + 1, true) : null;
        const klar = von || zw || uhrBei(i, false) !== null || (b !== null && uhrBei(j + 1, false) !== null);
        if (b && klar && uhr) { z.zweite = true; setze(i, a.n + 1 + b.n); continue; }
        if (b && klar && !KEINEUHR.has(w(j + 1 + b.n))) { uhr = a; uhr2 = b; setze(i, a.n + 1 + b.n); davor(i, W('von zwischen so ca etwa')); continue; }
      }
      const nachTag = i === N - 1 && i > 0 && weg[i - 1]! && !!tag && !uhr && T[i]!.art === 'zahl' && T[i - 1]!.art === 'wort';            // „morgen 8“
      const u = uhrBei(i, nachTag || cue && !ist(i - 1, 'auf', 'nach', 'vor', 'für') || (ist(i - 1, 'auf') && (i + 1 >= N || ist(i + 1, 'uhr') || TEIL.has(w(i + 1)))));
      if (u && !(datumDa && (T[i]!.art === 'zahl' ? punkt(i + 1) && datumDa.n > 1 : T[i]!.art === 'uhr' && T[i]!.raw.includes('.') && !ist(i - 1, 'um', 'gegen', 'von', 'ab') && !ist(i + 1, 'uhr')))) {
        if (uhr === undefined) uhr = u; else if (uhr2 === undefined && ist(i - 1, 'bis')) uhr2 = u; else z.zweite = true;
        if (ist(i - 1, 'ab')) z.ab = true;
        setze(i, u.n); davor(i, PRE_UHR); continue;
      }
      if (ist(i, 'mitternacht')) { uhr = { n: 1, min: 0, genau: true }; setze(i, 1); davor(i, W('um')); if (tag && 'day' in tag) tag = { day: addDays(tag.day, 1) }; else tag = { day: addDays(heute, 1) }; continue; }
    }
    /* Tag */
    const x = tagBei(i, cueTag);
    if (x) {
      if (!tag) { nimmTag(i, x); continue; }
      if (x.r && 'wd' in tag && 'day' in x.r) { nimmTag(i, x); continue; }                 // Freitag, den 24.
      if (x.r && 'day' in tag && 'wd' in x.r && x.n === 1 && weekday(tag.day) === x.r.wd) { setze(i, 1); continue; }
      if (x.r && 'wd' in x.r && ist(i - 1, 'und', ',') && wdh) { wtListe.push(x.r.wd); setze(i, 1); weg[i - 1] = true; continue; }
    }
    /* Tageszeit: nur wenn klar ist, dass sie eine Zeitangabe ist */
    const te = ist(i, 'morgen') && ist(i - 1, 'am') ? 'frueh' as const : TEIL.get(w(i));
    if (te && (T[i]!.t.endsWith('s') || ist(i, 'früh') || PRE_TAG.has(vor) || ist(i - 1, 'gegen') || (i > 0 && weg[i - 1])) && !(ist(i, 'nacht') && ist(i - 1, 'gute')) && !(ist(i, 'früh') && ist(i - 1, 'zu', 'so'))) { z.teil = te; setze(i, 1); davor(i, W('am in der gegen'), 2); continue; }
  }

  if (tag2) for (let i = 0; i < N - 1; i++) if (ist(i, 'von', 'vom') && !weg[i] && weg[i + 1]) weg[i] = true;

  function endeBei(i: number): { n: number; day: Day } | null {
    const lage = ist(i, 'ende') ? 2 : ist(i, 'mitte') ? 1 : 0; let j = i + 1;
    if (ist(j, 'der', 'des', 'vom', 'von')) j++;
    const mod = NAECHST.has(w(j)) ? 1 : UEBERN.has(w(j)) ? 2 : DIESE.has(w(j)) ? 0 : undefined; if (mod !== undefined) j++;
    if (ist(j, 'woche')) return { n: j + 1 - i, day: addDays(weekStart(heute), [0, 2, 4][lage]! + 7 * (mod ?? 0)) };
    let a: Day | undefined;
    if (ist(j, 'monat', 'monats')) a = addMonths(heute.slice(0, 8) + '01', mod ?? 0);
    else if (ist(j, 'jahr', 'jahres')) a = `${+heute.slice(0, 4) + (mod ?? 0)}-${['01', '06', '12'][lage]}-01`;
    else { const mo = wort(j, MONAT); if (mo) a = `${+heute.slice(0, 4) + (mo < +heute.slice(5, 7) ? 1 : 0)}-${String(mo).padStart(2, '0')}-01`; }
    if (!a) return null;
    return { n: j + 1 - i, day: lage === 2 ? addDays(addMonths(a, 1), -1) : lage === 1 ? addDays(a, 14) : a };
  }

  /* ---------- Rechnen ---------- */
  const zuTag = (r: TagRef, ab?: Day): Day => {
    if ('day' in r) return r.day[0] === '+' ? addDays(ab ?? heute, +r.day) : r.day;
    if (woche !== undefined) return addDays(weekStart(heute), 7 * woche + ((r.wd + 6) % 7));
    if (ab) return naechsterWT(r.wd, ab);
    return r.mod === 'l' ? addDays(naechsterWT(r.wd), -7) === heute ? addDays(heute, -7) : addDays(naechsterWT(r.wd), -7) : naechsterWT(r.wd);
  };
  if (tag) { z.day = zuTag(tag); if ('wd' in tag && tag.mod === null && woche === undefined && !plus && !wdh) z.wt = tag.wd; }
  else if (woche !== undefined && !wdh) { const mo = addDays(weekStart(heute), 7 * woche); z.day = woche === 0 ? heute : mo; z.bis = addDays(mo, 6); }
  if (plus) { const basis = z.day ?? heute; z.day = plusM ? addMonths(basis, plusM) : addDays(basis, plusT); if (plusM && plusT) z.day = addDays(z.day, plusT); }
  if (tag2) z.bis = zuTag(tag2, z.day);
  if (z.bis && z.day && z.bis < z.day) { z.bis = tag2 && 'wd' in tag2 ? naechsterWT(tag2.wd, z.day) : undefined; }

  if (rel !== undefined) { const t = new Date(jetzt.getTime() + rel * 60000); z.day = dayOf(t); z.time = timeFrom(t.getHours() * 60 + t.getMinutes()); }
  const spaet = z.teil === 'nachmittag' || z.teil === 'abend' || z.teil === 'nacht';
  const stell = (u: Uhr): number => {
    let x = u.min; if (u.genau && !(spaet && x < 720 && x >= 60)) return x;
    if (spaet) { if (x < 720 && !(z.teil === 'nacht' && x < 360)) x += 720; else if (z.teil === 'abend' && x >= 720 && x < 780) x = (x + 720) % 1440; }
    else if (z.teil !== 'frueh' && z.teil !== 'vormittag' && x < 420) x += 720;                          // „um 3“, „halb sechs“, „um sechs“ → nachmittags
    return x;
  };
  if (uhr) {
    let x = stell(uhr); const ueberNacht = !!uhr2 && x >= 1080 && uhr2.min < 360;                       // von 22 bis 1 Uhr
    if (z.day === heute && !uhr.genau && x < 720 && x < jetztMin && x + 720 > jetztMin && !z.teil && !(uhr2)) x += 720;       // heute um 8, gesagt um 10 → 20 Uhr
    z.time = timeFrom(x);
    if (uhr2) { let y = ueberNacht ? uhr2.min : stell(uhr2); if (!ueberNacht && y <= x && !uhr2.genau && y + 720 > x && y + 720 < 1440) y += 720; if (!uhr.genau && x + 720 < y && x < 480 && y >= 780 && y - x > 600) x += 720; z.time = timeFrom(x); z.ende = timeFrom(y); z.mins = (y - x + 1440) % 1440 || 1440; }
    if (!uhr.genau && !z.teil && x < 720) z.halbtag = true;
    z.teil = undefined;
  } else if (uhr2) z.ende = timeFrom(stell(uhr2));
  if (z.teil && !z.time && z.ganz) z.teil = undefined;

  if (wdh) {
    if (!wtListe.length && wdh.unit === 'week' && !wdh.weekdays && tag && 'wd' in tag) { wtListe.push(tag.wd); z.day = undefined; }
    const wds = wtListe.length ? [...new Set(wtListe)].sort((a, b) => a - b) : wdh.weekdays;
    let start = z.day ?? (wdh.unit === 'week' && wds?.length ? heute : heute);
    if (!z.day && z.time && minutesOf(z.time) < jetztMin) start = addDays(heute, 1);
    if (wds?.length) { let k = 0; while (!wds.includes(weekday(start)) && k++ < 7) start = addDays(start, 1); }
    z.repeat = { unit: wdh.unit, every: Math.max(1, wdh.every) };
    if (wdh.unit === 'week') z.repeat.weekdays = wds?.length ? wds : [weekday(start)];
    if (z.bis && tag2) z.repeat.until = z.bis; z.bis = undefined; z.day = start;
  }
  for (const k of ['time', 'ende', 'teil', 'bis', 'day'] as const) if (z[k] === undefined) delete z[k];
  z.rest = T.filter((_, i) => !weg[i]);
  return z;
}

/** „in 14 Tagen“ für Rückfragen und Prüfungen: Abstand zu heute */
export const tageBis = (d: Day, jetzt: Date) => daysBetween(dayOf(jetzt), d);
