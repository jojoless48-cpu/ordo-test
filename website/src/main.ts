import './stil.css';
import { formular } from './formular';
import { kapitel } from './kapitel';
import { setze, w } from './zustand';

kapitel(); formular();
const html = document.documentElement, abschnitte = [...document.querySelectorAll<HTMLElement>('[data-kapitel]')], karten = abschnitte.map((a) => a.querySelector<HTMLElement>('.karte')!);
/** Der Bogen zwischen zwei Kapiteln ist eine normale Seite: Er schiebt die Szene hinaus, und die nächste kommt hinter ihm herein. NACH = das Kapitel danach. */
const bogen = document.getElementById('grenzen')!, raum = document.getElementById('raum')!, NACH = abschnitte.findIndex((a) => a.id === 'tisch');
let oben: number[] = [], hoehe: number[] = [], haft: number[] = [], mehr: number[] = [], luecke = 0, sicht = innerHeight, breite = 0, kopf = 64;
/** Karte neben der Szene (breit oder Handy quer) oder darunter (hochkant). Dieselbe Bedingung steht in stil.css. */
const quer = matchMedia('(min-width: 900px), (min-width: 640px) and (min-aspect-ratio: 5/4)'), HALT = 30;
/** Wo die Blätter haften und wie viel Platz der Szene bleibt. Ist ein Blatt höher als sein Platz, wandert sein Inhalt beim Scrollen durch; so liegt nie etwas übereinander. */
function messe() {
  const neben = quer.matches, y = scrollY, alt = oben.map((o, i) => o - haft[i]), da = alt.filter((a) => y >= a - 2).length - 1;
  // Am Handy ändert die Adressleiste ständig die Höhe; nur echte Größenwechsel zählen.
  if (innerWidth !== breite || neben || Math.abs(innerHeight - sicht) > 160) { sicht = innerHeight; breite = innerWidth; }
  kopf = document.querySelector<HTMLElement>('.kopf')!.offsetHeight;
  const szene = Math.max(150, sicht * 0.29), platz = neben ? sicht - kopf - 26 : sicht - kopf - 18 - szene;
  karten.forEach((k, i) => {
    k.style.setProperty('--platz', `${platz}px`); const h = (hoehe[i] = k.offsetHeight); mehr[i] = Math.max(0, k.scrollHeight - k.clientHeight);
    const t = (haft[i] = neben ? Math.max(kopf + 12, kopf + (sicht - kopf - h) / 2) : i === 0 ? kopf + 14 : sicht - h - 10);
    k.style.setProperty('--oben', `${t}px`); abschnitte[i].style.setProperty('--haft', `${i === NACH ? 0 : t}px`); if (i === NACH) abschnitte[i].style.setProperty('--vor', `${t}px`); if (i === NACH - 1) abschnitte[i].style.setProperty('--luecke', `${Math.max(0, sicht - t - h)}px`); abschnitte[i].style.setProperty('--mehr', `${mehr[i] ? mehr[i] + 2 * HALT : 0}px`);
  });
  luecke = parseFloat(getComputedStyle(abschnitte[0]).paddingBottom) || 0;
  oben = abschnitte.map((a, i) => a.offsetTop + (i === NACH ? haft[i] : 0));
  // Wird ein Blatt durch die Bedienung höher, bleibt das Kapitel trotzdem stehen
  if (da > 0) { const d = oben[da] - haft[da] - alt[da]; if (Math.abs(d) > 0.5) scrollTo({ top: y + d, behavior: 'instant' }); } blaettere();
}
/** Inhalt hoher Blätter mit der Seite mitführen */
function blaettere() { karten.forEach((k, i) => { const s = Math.min(mehr[i], Math.max(0, scrollY - oben[i] + haft[i] - HALT)); if (mehr[i] || k.scrollTop) k.scrollTop = s; k.classList.toggle('weiter', s < mehr[i] - 3); }); }
/** Tastatur: was den Fokus bekommt, muss im Blatt sichtbar sein */
addEventListener('focusin', (e) => {
  const el = e.target as HTMLElement, i = karten.findIndex((k) => k.contains(el)); if (i < 0 || !mehr[i] || !html.classList.contains('raum')) return;
  requestAnimationFrame(() => { const k = karten[i], r = el.getBoundingClientRect(), q = k.getBoundingClientRect(); if (r.top >= q.top + 4 && r.bottom <= q.bottom - 4 && q.bottom <= innerHeight && Math.abs(q.top - haft[i]) < 2) return; const y = r.top - q.top + k.scrollTop; scrollTo({ top: oben[i] - haft[i] + HALT + Math.min(mehr[i], Math.max(0, y - (hoehe[i] - r.height) / 2)), behavior: 'instant' }); });
});
function lage() {
  const y = scrollY; let c = 0; for (let i = 1; i < oben.length; i++) { if (i === NACH) { if (y >= bogen.offsetTop - 1) c = i; continue; } const ab = oben[i] - luecke - haft[i - 1] - hoehe[i - 1], t = (y - ab) / (oben[i] - haft[i] - ab); if (t > 0) c = i - 1 + Math.min(1, t); } return c;
}
/** Fenster, in das die Szene eines Kapitels passen muss */
function frei(i: number) {
  if (quer.matches) { const x = karten[i].offsetLeft + karten[i].offsetWidth + 22; return { x, y: kopf + 10, b: innerWidth - x - 18, h: sicht - kopf - 22 }; }
  if (i === 0) { const y = kopf + 14 + hoehe[0] + 8; return { x: 10, y, b: innerWidth - 20, h: sicht - y - 10 }; }
  return { x: 10, y: kopf + 6, b: innerWidth - 20, h: haft[i] - kopf - 16 };
}
/** Szene mit dem Bogen verschieben. null = ganz verdeckt, dann ruht sie. */
function versatz(): number | null {
  const r = bogen.getBoundingClientRect(); if (r.top <= 0 && r.bottom >= innerHeight) return null;
  return r.top > 0 && r.top < innerHeight ? r.top - innerHeight : r.bottom > 0 && r.bottom < innerHeight ? r.bottom : 0;
}
const ansicht = document.getElementById('ansicht') as HTMLAnchorElement;
function ruhig() { html.classList.remove('raum', 'bereit'); ansicht.textContent = '3D-Ansicht'; ansicht.href = location.pathname; if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.createElement('canvas').getContext('webgl2')) ansicht.hidden = true; }

if (html.classList.contains('raum')) {
  let b3d: import('./welt/buehne').Buehne | undefined; messe(); let los: (() => void) | undefined; new ResizeObserver(() => { messe(); los?.(); }).observe(document.body); karten.forEach((k) => new ResizeObserver(() => { messe(); los?.(); }).observe(k));
  addEventListener('resize', messe); for (const i of document.querySelectorAll('.karte > .innen')) new ResizeObserver(() => { messe(); los?.(); }).observe(i);
  addEventListener('ordo-kein-3d', ruhig);
  // Kapitel verfolgen; wer weiterscrollt, ohne zu ziehen, sieht die Ordnung trotzdem entstehen.
  const roll = () => { blaettere(); const v = versatz(); raum.style.visibility = v === null ? 'hidden' : ''; raum.style.transform = v ? `translateY(${v}px)` : ''; if (b3d) { if (b3d.verdeckt && v !== null) b3d.wecke(3); b3d.verdeckt = v === null; b3d.verschoben = !!v; } const c = lage(); karten[0].style.opacity = String(Math.min(1, Math.max(0, 1.25 - c * 5))); setze('kapitel', Math.round(c)); if (c > 0.02 && !w.ordnung) setze('ordnung', true); };
  addEventListener('scroll', roll, { passive: true }); roll();
  // Erst Text, dann 3D
  const lade = () => import('./welt').then(({ starteWelt }) => starteWelt(document.getElementById('raum') as HTMLCanvasElement, frei, lage)).then((b) => {
    b3d = b; roll(); los = () => b.wecke(3); b.c = lage(); b.start(); html.classList.add('bereit');
    if (/[?&]pruef/.test(location.search)) void b.fertig.then(() => Object.assign(window, { ordo: { b, w, setze, frei, ziel: (i: number) => (i ? oben[i] - haft[i] + 2 : 0), mehr, versatz, lauf: (t: number) => { for (let i = 0; i < t * 60; i++) b.schritt(1 / 60); b.zeichne(); return { ...b.r.info.render, dreiecke: b.r.info.render.triangles }; } } }));
  }).catch((e) => { console.warn('3D nicht verfügbar:', e); ruhig(); });
  if (document.readyState === 'complete') lade(); else addEventListener('load', lade, { once: true });
} else ruhig();
