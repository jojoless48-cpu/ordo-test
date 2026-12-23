/** Ein kleiner gemeinsamer Zustand. Bedienung (HTML) und 3D-Welt lesen und schreiben ihn, keiner braucht den anderen. */
export type Knotenart = 'Entscheidung' | 'Aufgabe' | 'Frage';
export interface Zettel { id: string; name: string; x: number; z: number; hang: boolean }
export interface Werte {
  kapitel: number;
  ordnung: boolean;
  zettel: Zettel[];
  netz: boolean;
  satz: { i: number; n: number };
  brief: 'offen' | 'vorschau' | 'durch';
  brieftext: string;
  chiffre: string;
  protokoll: string[];
  tresor: 'offen' | 'rechnet' | 'zu';
  notiz: string;
  platte: string;
  falsch: number;
  wer: number;
  ton: boolean;
  naehe: number[];
  wahl: number;
  spricht: number;
  fluestern: boolean;
  knoten: Knotenart[];
  plan: number;
  mail: string;
  post: 'leer' | 'sendet' | 'erfolg' | 'fehler';
}
export const w: Werte = {
  kapitel: 0,
  ordnung: false,
  zettel: [
    { id: 'angebot', name: 'Angebot Tischlerei', x: -3.1, z: -1.9, hang: false },
    { id: 'material', name: 'Material bestellen', x: 0.2, z: -2.2, hang: false },
    { id: 'rueckruf', name: 'Rückruf Frau Brandt', x: 3.3, z: -1.6, hang: false },
    { id: 'steuer', name: 'Belege für die Steuer', x: -1.6, z: 0.8, hang: false },
    { id: 'idee', name: 'Idee fürs Schaufenster', x: 2.0, z: 1.0, hang: false },
  ],
  netz: true,
  satz: { i: -1, n: 0 },
  brief: 'offen',
  brieftext: '',
  chiffre: '',
  protokoll: [],
  tresor: 'offen',
  notiz: '',
  platte: '',
  falsch: 0,
  wer: 0,
  ton: false,
  naehe: [0.55, 0.3, 0.7, 0.4],
  wahl: 0,
  spricht: -1,
  fluestern: false,
  knoten: [],
  plan: 0,
  mail: '',
  post: 'leer',
};
type Hoerer<K extends keyof Werte> = (v: Werte[K]) => void;
const hoerer = new Map<keyof Werte, Set<Hoerer<never>>>();
export function setze<K extends keyof Werte>(k: K, v: Werte[K]) {
  if (Object.is(w[k], v)) return;
  w[k] = v;
  hoerer.get(k)?.forEach((f) => (f as Hoerer<K>)(v));
}
export function hoere<K extends keyof Werte>(k: K, f: Hoerer<K>, sofort = false) {
  if (!hoerer.has(k)) hoerer.set(k, new Set());
  hoerer.get(k)!.add(f as Hoerer<never>);
  if (sofort) f(w[k]);
}
/** Feste Vorführsätze für Kapitel 3. `papier` ist, was in 3D und als Text erscheint. */
export const SAETZE = [
  { satz: 'Morgen um 10 Telefonat mit Frau Brandt', art: 'Termin', titel: 'Telefonat Frau Brandt', zeilen: ['Morgen, 10:00 Uhr', '30 Minuten'], farbe: 'himmel' },
  { satz: 'Schreib mir eine Liste: Leim, Schrauben, Schleifpapier', art: 'Liste', titel: 'Einkaufen', zeilen: ['Leim', 'Schrauben', 'Schleifpapier'], farbe: 'butter' },
  { satz: 'Was steht heute noch an?', art: 'Antwort', titel: 'Heute noch zwei Dinge', zeilen: ['14:30 Angebot Tischlerei', '16:00 Material bestellen'], farbe: 'blatt' },
  { satz: 'Verschieb das Angebot auf Freitag', art: 'Änderung', titel: 'Angebot Tischlerei', zeilen: ['Neu: Freitag, 9:00 Uhr', 'Vorher: heute, 14:30 Uhr'], farbe: 'salbei' },
] as const;
/** Wer sieht was? Zeilen wie in der Tabelle im HTML, Spalten: du, wir, Mailanbieter, WLAN. 2 = lesbar, 1 = nur dass es stattfindet, 0 = nichts. */
export const WER = ['Du', 'Wir', 'Mailanbieter', 'WLAN'] as const;
export const EINBLICK = [[2, 0, 0, 0], [2, 0, 2, 0], [2, 0, 0, 0], [2, 0, 0, 0], [2, 1, 1, 1]] as const;
export const PERSONEN = ['Mira', 'Jonas', 'Aylin', 'Tom'] as const;
export const PLAN = [
  { kurz: 'Grundversion', wann: 'Stand heute' },
  { kurz: 'ORDO Meet', wann: 'Als Nächstes' },
  { kurz: 'Mehr Berufe', wann: 'Geplant danach' },
  { kurz: 'Teamflächen', wann: 'Geplant danach' },
  { kurz: 'Handy-App', wann: 'Geplant danach' },
  { kurz: 'Fertige Version', wann: 'Geplant für Juni 2027' },
] as const;
/** Uhrzeit am Tagesfaden: x von -5 bis 5 entspricht 8 bis 18 Uhr, auf Viertelstunden gerundet. */
export function uhrzeit(x: number) {
  const m = Math.round((8 + ((Math.max(-5, Math.min(5, x)) + 5) / 10) * 10) * 4) * 15;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}
