import './stil.css';
import { formular } from './formular';
import { ladeKnopf } from './laden';
import { kapitel } from './kapitel';
import { setze, w } from './zustand';

kapitel(); formular(); ladeKnopf(document.getElementById('laden-knopf') as HTMLAnchorElement);
const html = document.documentElement, abschnitte = [...document.querySelectorAll<HTMLElement>('[data-kapitel]')], karten = abschnitte.map((a) => a.querySelector<HTMLElement>('.karte')!);
let oben: number[] = [], hoehe: number[] = [], haft: number[] = [], luecke = 0, sicht = innerHeight, breite = 0;
const schmal = () => innerWidth < 900;
/** Wo die Blätter haften und wie viel Platz der Szene bleibt */
function messe() {
  // Am Handy ändert die Adressleiste ständig die Höhe; nur echte Größenwechsel zählen.
  if (innerWidth !== breite || !schmal() || Math.abs(innerHeight - sicht) > 160) { sicht = innerHeight; breite = innerWidth; }
  hoehe = karten.map((k) => k.offsetHeight);
  karten.forEach((k, i) => { const h = hoehe[i], t = schmal() ? (i === 0 ? 82 : Math.max(74, sicht - h - 10)) : Math.max(76, (sicht - h) / 2 + (i ? 14 : 0)); haft[i] = t; k.style.setProperty('--oben', `${t}px`); });
  luecke = parseFloat(getComputedStyle(abschnitte[0]).paddingBottom) || 0;
  oben = abschnitte.map((a) => a.offsetTop);
}
function lage() {
  const y = scrollY; let c = 0; for (let i = 1; i < oben.length; i++) { const ab = oben[i] - luecke - haft[i - 1] - hoehe[i - 1], t = (y - ab) / (oben[i] - haft[i] - ab); if (t > 0) c = i - 1 + Math.min(1, t); } return c;
}
function frei(i: number) {
  const h = hoehe[i], m = 14;
  if (!schmal()) { const x = karten[i].offsetLeft + karten[i].offsetWidth + 26; return { x, y: 74, b: innerWidth - x - 26, h: sicht - 92 }; }
  if (i === 0) { const y = 82 + h + 4; return { x: 0, y, b: innerWidth, h: Math.max(220, sicht - y - 6) }; }
  const t = haft[i]; return { x: 4, y: 68, b: innerWidth - 8, h: Math.max(180, t - 68 - m) };
}
const ansicht = document.getElementById('ansicht') as HTMLAnchorElement;
function ruhig() { html.classList.remove('raum', 'bereit'); ansicht.textContent = '3D-Ansicht'; ansicht.href = location.pathname; if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.createElement('canvas').getContext('webgl2')) ansicht.hidden = true; }

if (html.classList.contains('raum')) {
  messe(); let los: (() => void) | undefined; new ResizeObserver(() => { messe(); los?.(); }).observe(document.body); karten.forEach((k) => new ResizeObserver(() => { messe(); los?.(); }).observe(k));
  addEventListener('resize', messe);
  addEventListener('ordo-kein-3d', ruhig);
  // Kapitel verfolgen; wer weiterscrollt, ohne zu ziehen, sieht die Ordnung trotzdem entstehen.
  const roll = () => { const c = lage(); karten[0].style.opacity = String(Math.min(1, Math.max(0, 1.25 - c * 5))); setze('kapitel', Math.round(c)); if (c > 0.02 && !w.ordnung) setze('ordnung', true); };
  addEventListener('scroll', roll, { passive: true }); roll();
  // Erst Text, dann 3D
  const lade = () => import('./welt').then(({ starteWelt }) => starteWelt(document.getElementById('raum') as HTMLCanvasElement, frei, lage)).then((b) => {
    los = () => b.wecke(3); b.c = lage(); b.start(); html.classList.add('bereit');
    if (/[?&]pruef/.test(location.search)) void b.fertig.then(() => Object.assign(window, { ordo: { b, w, setze, lauf: (t: number) => { for (let i = 0; i < t * 60; i++) b.schritt(1 / 60); b.zeichne(); return { ...b.r.info.render, dreiecke: b.r.info.render.triangles }; } } }));
  }).catch((e) => { console.warn('3D nicht verfügbar:', e); ruhig(); });
  if (document.readyState === 'complete') lade(); else addEventListener('load', lade, { once: true });
} else ruhig();
