/* Alles, was sich an der Oberfläche einstellen lässt. EINE Liste für Einstellungen, KI und Prüfung: Wer hier etwas ergänzt, hat es überall. */
export interface Element { name: string; was: string; werte: Record<string, string>; start: string }
export const ELEMENTE = {
  uhrzeit: { name: 'Uhrzeit am Faden', was: 'die rote Uhrzeit am Tagesfaden', werte: { an: 'An', aus: 'Aus' }, start: 'an' },
  tagesfaden: { name: 'Tagesfaden', was: 'der rote Faden mit den Terminen von heute unten', werte: { an: 'An', aus: 'Aus' }, start: 'an' },
  datum: { name: 'Datum am Kalender', was: 'die Zahl des Tages auf der Kalender-Lasche', werte: { an: 'An', aus: 'Aus' }, start: 'an' },
  helligkeit: { name: 'Hell oder dunkel', was: 'heller oder dunkler Modus', werte: { auto: 'Wie das System', hell: 'Hell', dunkel: 'Dunkel' }, start: 'auto' },
  farbe: { name: 'Farbe', was: 'Grundfarbe der ganzen App', werte: { kuehl: 'Kühl', sand: 'Sand', salbei: 'Salbei', himmel: 'Himmel', rose: 'Rosé', flieder: 'Flieder' }, start: 'kuehl' },
  fadenfarbe: { name: 'Fadenfarbe', was: 'Farbe des Fadens', werte: { rot: 'Rot', blau: 'Blau', gruen: 'Grün', ocker: 'Ocker', violett: 'Violett', tinte: 'Tinte' }, start: 'rot' },
  raster: { name: 'Muster der Fläche', was: 'Muster im Hintergrund der Fläche', werte: { ohne: 'Ohne', punkte: 'Punkte', linien: 'Linien' }, start: 'ohne' },
  schrift: { name: 'Schrift', was: 'Schriftart', werte: { klar: 'Klar', buch: 'Buch', schreibmaschine: 'Schreibmaschine' }, start: 'klar' },
  groesse: { name: 'Größe', was: 'Größe von Schrift und Bedienung', werte: { klein: 'Klein', normal: 'Normal', gross: 'Groß', sehr_gross: 'Sehr groß' }, start: 'normal' },
  ecken: { name: 'Ecken', was: 'Form der Ecken', werte: { eckig: 'Eckig', weich: 'Weich', rund: 'Rund' }, start: 'weich' },
  schatten: { name: 'Schatten', was: 'Schatten unter Papier und Fenstern', werte: { an: 'An', aus: 'Aus' }, start: 'an' },
  bewegung: { name: 'Bewegung', was: 'Animationen', werte: { voll: 'Voll', ruhig: 'Ruhig', aus: 'Aus' }, start: 'voll' },
  kontakte: { name: 'Kontakte', was: 'wo die Kontakte sind', werte: { rand: 'Am Rand versteckt', links: 'Links angehängt', rechts: 'Rechts angehängt', lose: 'Loses Fenster', weg: 'Ausgeblendet' }, start: 'rand' },
  kalender: { name: 'Kalender', was: 'wo der Kalender ist', werte: { rand: 'Am Rand versteckt', links: 'Links angehängt', rechts: 'Rechts angehängt', lose: 'Loses Fenster', weg: 'Ausgeblendet' }, start: 'rand' },
} satisfies Record<string, Element>;
export type Was = keyof typeof ELEMENTE;
export type Aussehen = Partial<Record<Was, string>>;
export const element = (w: string): Element | undefined => (Object.hasOwn(ELEMENTE, w) ? ELEMENTE[w as Was] : undefined);
export const wert = (a: Aussehen | undefined, w: Was): string => { const e: Element = ELEMENTE[w], v = a?.[w]; return v && Object.hasOwn(e.werte, v) ? v : e.start; };
export function pruefeAussehen(x: unknown): Aussehen { const o: Aussehen = {}; if (x && typeof x === 'object') for (const w of Object.keys(ELEMENTE) as Was[]) { const v = (x as Record<string, unknown>)[w]; if (typeof v === 'string' && Object.hasOwn(ELEMENTE[w].werte, v)) o[w] = v; } return o; }
/** In einem Satz, was sich geändert hat */
export const sagAussehen = (a: Aussehen): string => (Object.entries(a) as [Was, string][]).map(([w, v]) => `${ELEMENTE[w].name}: ${(ELEMENTE[w].werte as Record<string, string>)[v]}`).join(', ') + '.';
