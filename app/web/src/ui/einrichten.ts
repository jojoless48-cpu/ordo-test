/* Einrichtung: Blätter hängen an einem Faden; jeder Schritt zieht das nächste herein. Alles lässt sich überspringen und später in den Einstellungen nachholen. */
import { POST_DA } from '../core/post.js';
import { ARBEIT, type Profil } from '../core/model.js';
import type { Aussehen } from '../core/aussehen.js';
import type { App } from './app.js';
import type { SettingsView } from './settings.js';
import { calm, dialog, h, s } from './dom.js';
import { kalenderForm, mailForm, verbindungen } from './verbinden.js';

export function einrichten(app: App, st: SettingsView, datei: () => void): void {
  let i = 0, blatt: HTMLElement | null = null; const name = h('input', { type: 'text', value: app.settings().name, maxlength: 80, autocomplete: 'name' }), merkeName = () => { const n = name.value.trim(); if (n !== app.settings().name) app.set({ name: n }); };
  const da = (t: string) => h('p', { class: 'geschafft', role: 'status' }, t);
  const post = () => { const box = h('div', {}); const neu = () => box.replaceChildren(mailForm(app, (n, m) => (box.closest('.papierbogen')?.querySelector('.weiter')?.replaceChildren('Weiter'), box.replaceChildren(da(`${m} ist verbunden. ${n === 1 ? 'Ein Brief liegt' : `${n} Briefe liegen`} im Eingang, die neueren kommen gerade an.`), h('button', { class: 'btn', onclick: neu }, 'Noch ein Konto'))))); if (app.post.mitPost().length) box.append(verbindungen(app)); else neu(); return box; };
  const kal = () => { const box = h('div', {}), mitDav = app.post.konten().filter((k) => k.dav?.kalender); box.append(mitDav.length ? da(`Der Kalender von ${mitDav.map((k) => k.mail).join(' und ')} ist schon dabei.`) : '', kalenderForm(app, (n) => box.prepend(da(`Verbunden, ${n} Termine.`))), h('div', { class: 'ausdatei' }, h('h3', {}, 'Kontakte'), h('button', { type: 'button', class: 'btn', onclick: datei }, 'Aus einer Datei (.vcf)'))); return box; };
  /* Jede Antwort stellt gleich etwas ein: Wer den Kalender im Blick will, sieht dabei, dass man Teile anhängen kann */
  const arbeit = () => {
    const p = (): Profil => app.settings().profil ?? { arbeit: [], anrede: 'sie', laenge: 'kurz' }, set = (x: Partial<Profil>) => app.set({ profil: { ...p(), ...x } }); if (!app.settings().profil) set({});
    const reihe = (frage: string, ws: [string, string][], an: (v: string) => boolean, tu: (v: string) => void) => { const g = h('div', { class: 'pillen', role: 'group', 'aria-label': frage }, ...ws.map(([v, l]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(an(v)), onclick: () => { tu(v); for (const b of g.children) b.setAttribute('aria-pressed', String(an((b as HTMLElement).dataset.v!))); } }, l))); return h('div', { class: 'pillenreihe' }, h('span', {}, frage), g); };
    const blick = (v: string): Aussehen => ({ kontakte: v === 'menschen' || v === 'beides' ? 'links' : 'rand', kalender: v === 'tag' || v === 'beides' ? 'rechts' : 'rand' }), jetzt = () => app.settings().aussehen ?? {};
    return h('div', { class: 'fragen' }, reihe('Womit hast du zu tun?', Object.entries(ARBEIT), (v) => p().arbeit.includes(v as 'buero'), (v) => { const a = p().arbeit, w = v as 'buero'; set({ arbeit: a.includes(w) ? a.filter((x) => x !== w) : [...a, w] }); }),
      reihe('Was soll neben deiner Fläche offen bleiben?', [['nichts', 'Nichts'], ['tag', 'Mein Tag'], ['menschen', 'Meine Kontakte'], ['beides', 'Beides']], (v) => { const b = blick(v), j = jetzt(); return (j.kontakte ?? 'rand') === b.kontakte && (j.kalender ?? 'rand') === b.kalender; }, (v) => app.set({ aussehen: { ...jetzt(), ...blick(v) } })),
      reihe('Wie schreibst du anderen meistens?', [['sie', 'Mit Sie'], ['du', 'Mit du']], (v) => p().anrede === v, (v) => set({ anrede: v as 'du' })), reihe('Und wie lang?', [['kurz', 'Kurz'], ['ausfuehrlich', 'Ausführlich']], (v) => p().laenge === v, (v) => set({ laenge: v as 'kurz' })));
  };
  const seiten: { titel: string; text?: string; /** Solange das noch nicht getan ist, heißt der Knopf unten „Überspringen“ */ offen?: () => boolean; bau: () => HTMLElement; /** Die Fläche dahinter zeigen, weil sich dort etwas tut */ durch?: true }[] = [
    { titel: 'Wie heißt du?', text: 'So sehen dich andere am Tisch und in deinen Briefen.', bau: () => h('div', { class: 'eingabe' }, h('label', {}, 'Name', name)) },
    ...(POST_DA() ? [{ titel: 'Deine Post', text: 'Unyo ordnet Briefe nach Menschen, nicht nach Postfächern. Du kannst mehrere Konten verbinden.', bau: post, offen: () => !app.post.mitPost().length }, { titel: 'Termine und Kontakte', bau: kal }] : []),
    { titel: 'So arbeitest du', text: 'Danach richtet sich, was offen ist und wie Unyo für dich schreibt.', bau: arbeit, durch: true },
    { titel: 'Eigene KI', text: 'Mit einem Sprachmodell versteht Unyo freie Sätze und schreibt Texte für dich. Es ist kostenlos und läuft nur auf diesem Rechner. Du kannst weitermachen, während es lädt.', bau: () => st.aiPart(true) },
    { titel: 'Dein Aussehen', bau: () => st.look(['helligkeit', 'farbe', 'fadenfarbe', 'schrift', 'groesse']) },
  ];
  const leine = s('svg', { class: 'leine', viewBox: '0 0 1000 60', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { d: 'M0 18Q500 62 1000 18', 'vector-effect': 'non-scaling-stroke' })), knoten = h('ol', { class: 'knoten', 'aria-label': 'Schritte' }), halter = h('div', { class: 'halter' });
  const geh = (n: number) => { merkeName(); if (n >= seiten.length) { d.close(); return; } const vor = n >= i, alt = blatt; i = n; const p = seiten[n]!; d.el.classList.toggle('durch', !!p.durch);
    const kopf = h('h1', { tabindex: -1 }, p.titel); blatt = h('section', { class: 'haengt' }, h('i', { class: 'klammer', 'aria-hidden': 'true' }), h('div', { class: 'papierbogen' }, kopf, p.text ? h('p', {}, p.text) : null, p.bau(), h('div', { class: 'knoepfe' }, n ? h('button', { class: 'btn leise', onclick: () => geh(n - 1) }, 'Zurück') : h('span', {}), h('button', { class: 'btn weiter', onclick: () => geh(n + 1) }, n === seiten.length - 1 ? 'Loslegen' : p.offen?.() ? 'Überspringen' : 'Weiter')))); halter.append(blatt);
    knoten.replaceChildren(...seiten.map((x, k) => h('li', {}, h('button', { class: k < n ? 'war' : '', 'aria-current': k === n ? 'step' : undefined, 'aria-label': x.titel, title: x.titel, onclick: () => geh(k) }))));
    if (alt) { alt.inert = true; const r = vor ? 1 : -1; if (calm()) alt.remove(); else { void alt.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-70 * r}vw) rotate(${7 * r}deg)`, opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }).finished.finally(() => alt.remove()); blatt.animate([{ transform: `translateX(${70 * r}vw) rotate(${-9 * r}deg)` }, { transform: `translateX(${-6 * r}px) rotate(${3 * r}deg)`, offset: 0.62 }, { transform: `rotate(${-1.2 * r}deg)`, offset: 0.82 }, { transform: 'none' }], { duration: 820, easing: 'cubic-bezier(.2,.7,.2,1)' }); leine.animate([{ transform: 'none' }, { transform: 'scaleY(1.5)', offset: 0.35 }, { transform: 'scaleY(.85)', offset: 0.65 }, { transform: 'none' }], { duration: 820, easing: 'ease-out' }); } }
    (n === 0 ? name : kopf).focus({ preventScroll: true }); };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); geh(1); } });
  const d = dialog('einrichten', 'Unyo einrichten', [leine, h('div', { class: 'marke' }, 'Unyo'), knoten, h('button', { class: 'btn leise spaeter', onclick: () => d.close() }, 'Später'), halter], () => { merkeName(); app.set({ eingerichtet: true }); });
  geh(0);
}
