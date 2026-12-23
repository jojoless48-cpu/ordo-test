import './stil.css';
import { formular } from './formular';

/* Die Seite: Text, fertige Filme aus der 3D-Szene, die einmal abspielen, sobald man hinscrollt, und die Bewerbung.
   Wer wenig Bewegung eingestellt hat, sieht gleich das Schlussbild. */
formular();
const html = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (still) html.classList.add('still');

const filme = [...document.querySelectorAll<HTMLElement>('.film')];
function spiele(f: HTMLElement) {
  const v = f.querySelector('video')!, b = f.querySelector<HTMLButtonElement>('.nochmal')!;
  if (still) return;
  b.hidden = true; v.preload = 'auto'; v.currentTime = 0;
  // Ohne Ton darf jeder Browser abspielen; klappt es trotzdem nicht, bleibt das Startbild und der Knopf
  v.play().catch(() => { b.hidden = false; });
}
for (const f of filme) {
  const v = f.querySelector('video')!, b = f.querySelector<HTMLButtonElement>('.nochmal')!;
  v.addEventListener('ended', () => { b.hidden = false; f.classList.add('fertig'); });
  b.addEventListener('click', () => spiele(f));
}
if (!still) {
  const gesehen = new WeakSet<Element>();
  const io = new IntersectionObserver((es) => { for (const e of es) { const f = e.target as HTMLElement, v = f.querySelector('video')!;
    if (e.isIntersecting && !gesehen.has(f)) { gesehen.add(f); spiele(f); } else if (!e.isIntersecting && !v.paused) v.pause(); } }, { threshold: 0.45 });
  filme.forEach((f) => io.observe(f));
}
document.getElementById('ziehen')?.addEventListener('click', () => { const f = document.querySelector<HTMLElement>('#anfang .film')!; if (still) html.classList.remove('still'); spiele(f); });

// Text gleitet sanft herein, einmal
const zeige = [...document.querySelectorAll('.zeige')];
if (still || !('IntersectionObserver' in window)) zeige.forEach((z) => z.classList.add('da'));
else { html.classList.add('gleiten'); const io = new IntersectionObserver((es, o) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('da'); o.unobserve(e.target); } }, { threshold: 0.12 }); zeige.forEach((z) => io.observe(z)); }
