/* Gezeichnetes: Werkzeuge in Tinte, Spule und Tür für den Tisch. Alles eigene Linien, kein Baukasten. */
import { ordne, stelle, type Sitz } from './anordnung.js';
import { pfad, schnur } from './faden.js';
const NS = 'http://www.w3.org/2000/svg';
type S = [tag: string, attr: Record<string, string | number>, ...kids: S[]];
function bau([tag, attr, ...kids]: S): SVGElement { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v)); e.append(...kids.map(bau)); return e; }
const bild = (cls: string, box: string, ...kids: S[]): SVGSVGElement => bau(['svg', { class: cls, viewBox: box, 'aria-hidden': 'true' }, ...kids]) as SVGSVGElement;

const WEG: Record<string, string[]> = {
  mikro: ['M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3Z', 'M5.8 11.2c.1 3.6 2.7 6 6.2 6s6.1-2.4 6.2-6M12 17.4v3.1M9 20.6h6'],
  kamera: ['M4.6 7.2h8.6a1.6 1.6 0 0 1 1.6 1.6v6.4a1.6 1.6 0 0 1-1.6 1.6H4.6A1.6 1.6 0 0 1 3 15.2V8.8a1.6 1.6 0 0 1 1.6-1.6Z', 'm14.9 10.6 4.9-2.9c.6-.3 1.2 0 1.2.7v7.2c0 .7-.6 1-1.2.7l-4.9-2.9'],
  legen: ['M7.4 3.6h9.2l-.4 8.2-4.4 1.6-4.8-.6.4-9.2Z', 'M9.6 6.8h4.6M9.5 9.5h3', 'M3.2 16.4c2.8 1.8 5.6 2.6 8.8 2.6s6-.8 8.8-2.6'],
  knoten: ['M2.6 13.2c3.6.2 6.1-.9 8.4-3.3 1.9-2 5-2.6 6.1-.8 1.3 2.2-1.2 4.4-4.3 4.2-3-.2-5.4-1.6-6.5.4-1 1.9 1.4 3.7 3.6 2.5 2.4-1.3 3.2-3.9 6-4.9 1.8-.6 3.6-.5 5.5-.4'],
  melden: ['M8.2 12.200V6.500a1.3 1.3 0 0 1 2.6 0v4.300M10.8 10.400V4.700a1.3 1.3 0 0 1 2.6 0v5.700M13.4 10.600V6a1.3 1.3 0 0 1 2.6 0v7.400c0 4-1.9 7-5.3 7-2.5 0-3.8-1.3-5-3.700l-1.6-3.300c-.7-1.5 1.3-2.6 2.3-1.200l1.8 2.4'],
  auf: ['M7 3.600v16.800M7 12.400h9.600M16.6 12.400v8M7 5.200c3.2-.9 4.6-.4 4.6 1.700s-1.4 2.8-4.6 2.6'],
  geraete: ['M4 7.500h8.200M16.8 7.500H20M4 16.500h3.200M11.8 16.500H20', 'M14.5 5.200a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.600ZM9.5 14.200a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.600Z'],
  voll: ['M4 9V4.500h4.500M15.5 4.500H20V9M20 15v4.500h-4.500M8.5 19.500H4V15'],
};
export const zeichen = (n: string): SVGSVGElement => bild('zeichen', '0 0 24 24', ...(WEG[n] ?? []).map((d): S => ['path', { d }]), ['path', { d: 'M4.5 3.8 19.7 20.2', class: 'strich' }]);

/** Garnrolle: von ihr kommt der Faden */
export const spule = (): SVGSVGElement => bild('spule-bild', '0 0 36 44',
  ['ellipse', { cx: 20.5, cy: 38, rx: 14, ry: 5, class: 'sp-schatten' }], ['path', { d: 'M5 35c0 3 5.8 5.4 13 5.400S31 38 31 35l-1.5-3h-23Z', class: 'sp-holz' }], ['ellipse', { cx: 18, cy: 33, rx: 13, ry: 5.2, class: 'sp-holz hell' }],
  ['path', { d: 'M8 12h20v20c0 2.3-4.5 4-10 4S8 34.3 8 32Z', class: 'sp-garn' }], ['path', { d: 'M8 17c3 2.6 17 2.6 20 0M8 21.500c3 2.6 17 2.6 20 0M8 26c3 2.6 17 2.6 20 0M8 30.500c3 2.6 17 2.6 20 0', class: 'sp-lagen' }],
  ['path', { d: 'M5 9v3c0 3 5.8 5.4 13 5.400S31 15 31 12V9Z', class: 'sp-holz' }], ['ellipse', { cx: 18, cy: 9, rx: 13, ry: 5.4, class: 'sp-holz hell' }], ['ellipse', { cx: 18, cy: 9, rx: 3.4, ry: 1.5, class: 'sp-loch' }]);

/** Angelehnte Tür; der eigene Faden führt schon darunter durch */
export const tuer = (): SVGSVGElement => bild('tuer-bild', '0 0 120 180', ['path', { d: 'M12 176V20q0-8 8-8h80q8 0 8 8v156Z', class: 't-spalt' }], ['path', { d: 'M12 176V20q0-8 8-8h66q7 0 7 8.500V176Z', class: 't-blatt' }], ['path', { d: 'M26 34h50v52H26ZM26 102h50v56H26Z', class: 't-feld' }], ['circle', { cx: 83, cy: 98, r: 3.6, class: 't-knauf' }], ['path', { d: 'M2 176h116', class: 't-boden' }]);

/** Kleine Runde für die Startseite, mit derselben Anordnung und derselben Schnur gebaut wie der echte Tisch */
export function runde(): SVGSVGElement {
  const W = 560, H = 440, sitze: Sitz[] = [0, 0.21, 0.4, 0.6, 0.79].map((f, i) => ({ id: String(i), f })), p = ordne({ W, H, sitze }), t = p.platte, von = 0.9, wer = p.plaetze[2]!;
  const rund = (g: number) => `M${p.bahn.map((_, i) => { const s = stelle(p.bahn, i / p.bahn.length); return `${(s.x + s.nx * g).toFixed(1)} ${(s.y + s.ny * g).toFixed(1)}`; }).join('L')}Z`;
  const d = pfad(schnur(p.bahn, von, 0.965, [{ u: wer.u, r: wer.d / 2 + 6, w: 1, pegel: 0 }], 0, 3)), sp = stelle(p.bahn, von), cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  const svg = bild('runde', `0 0 ${W} ${H}`, ['path', { d: rund(18), class: 'r-schatten', transform: 'translate(10 16)' }], ['path', { d: rund(18), class: 'r-kante', transform: 'translate(0 7)' }], ['path', { d: rund(18), class: 'r-platte' }],
    ['g', { transform: `rotate(-7 ${cx - 45} ${cy})` }, ['rect', { x: cx - 92, y: cy - 34, width: 84, height: 66, rx: 6, class: 'r-zettel butter' }], ['path', { d: `M${cx - 80} ${cy - 18}h46M${cx - 80} ${cy - 5}h60M${cx - 80} ${cy + 8}h38`, class: 'r-schrift' }]],
    ['g', { transform: `rotate(5 ${cx + 48} ${cy + 6})` }, ['rect', { x: cx + 10, y: cy - 24, width: 76, height: 58, rx: 6, class: 'r-zettel salbei' }], ['path', { d: `M${cx + 22} ${cy - 9}h40M${cx + 22} ${cy + 4}h52M${cx + 22} ${cy + 17}h30`, class: 'r-schrift' }]],
    ['path', { d, class: 'faden-schatten' }], ['path', { d, class: 'faden-linie' }], ['path', { d, class: 'faden-drall' }],
    ...p.plaetze.flatMap((q, i): S[] => [['circle', { cx: q.x + 3, cy: q.y + 6, r: q.d / 2, class: 'r-schatten' }], ['circle', { cx: q.x, cy: q.y, r: q.d / 2, class: 'r-mensch m' + i }], ['path', { d: `M${q.x - q.d * 0.33} ${q.y + q.d * 0.375}c${q.d * 0.03} ${-q.d * 0.27} ${q.d * 0.63} ${-q.d * 0.27} ${q.d * 0.66} 0a${q.d / 2} ${q.d / 2} 0 0 1 ${-q.d * 0.66} 0Z`, class: 'r-leib' }], ['circle', { cx: q.x, cy: q.y - q.d * 0.1, r: q.d * 0.165, class: 'r-leib' }]]));
  const g = spule(); g.setAttribute('x', String(sp.x - 18)); g.setAttribute('y', String(sp.y - 26)); g.setAttribute('width', '36'); g.setAttribute('height', '44'); svg.append(g); return svg;
}

/** Der Faden an der Tischkante im Vorraum, mit der Schlinge um den eigenen Platz: Bild 180 breit, Mitte bei (800, 132) */
export function eintritt(): SVGSVGElement {
  const y = 228, R = 96, k = R * 0.5523, w = `M-20 ${y - 3}C160 ${y + 9} 330 ${y - 10} 520 ${y}S700 ${y} 800 ${y}`, r = `C${800 + k} ${y} ${800 + R} ${y - R + k} ${800 + R} ${y - R}S${800 + k} ${y - 2 * R} 800 ${y - 2 * R}S${800 - R} ${y - R - k} ${800 - R} ${y - R}S${800 - k} ${y} 800 ${y}`, z = `C900 ${y} 1000 ${y + 1} 1090 ${y}S1440 ${y - 9} 1620 ${y + 4}`;
  return bild('faden lang', '0 0 1600 260', ...['faden-schatten', 'faden-linie', 'faden-drall'].map((c): S => ['path', { d: w + r + z, class: c }]));
}
