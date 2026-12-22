/** Bedienung im HTML. Kennt die 3D-Welt nicht, nur den gemeinsamen Zustand. */
import { entschluessle, kannVerschluesseln, verschluessle } from './krypto';
import { tonAn, tonAus } from './ton';
import { hoere, PERSONEN, SAETZE, setze, uhrzeit, w, type Knotenart } from './zustand';
const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const druck = (e: HTMLElement, v: boolean) => e.setAttribute('aria-pressed', String(v));
const FARBEN = ['var(--himmel)', '#EFF2F3', 'var(--butter)', 'var(--rose)', 'var(--salbei)'];

export function kapitel() {
  // 1
  $('ziehen').addEventListener('click', () => setze('ordnung', !w.ordnung));
  hoere('ordnung', (v) => { $('ziehen').textContent = v ? 'Wieder mischen' : 'Am Faden ziehen'; $('ordnung-text').textContent = v ? 'Ordo ist Latein und heißt Ordnung.' : 'Gemacht für Selbstständige und kleine Firmen.'; });

  // 2
  const knoepfe = w.zettel.map((z, i) => {
    const li = document.createElement('li'), k = document.createElement('button'), s = document.createElement('span'); k.type = 'button'; k.style.setProperty('--f', FARBEN[i]); k.append(z.name, s); li.append(k); $('zettel').append(li);
    const aendere = (d: Partial<typeof z>) => setze('zettel', w.zettel.map((q, j) => (j === i ? { ...q, ...d } : q)));
    k.addEventListener('click', () => { const q = w.zettel[i]; aendere(q.hang ? { hang: false, z: [-1.9, -2.2, -1.6, 0.9, 1][i] } : { hang: true, x: frei(q.x, i) }); sage(i); });
    k.addEventListener('keydown', (e) => { const r = ({ ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] } as Record<string, number[]>)[e.key]; if (!r) return; e.preventDefault(); const q = w.zettel[i], x = Math.max(-4.7, Math.min(4.7, q.x + r[0]));
      if (q.hang) aendere(r[1] < 0 ? { hang: false, z: 2 } : { x }); else aendere(q.z + r[1] > 2.3 ? { hang: true } : { x, z: Math.max(-2.7, q.z + r[1]) }); sage(i); });
    return s;
  });
  /** freie Stelle am Faden, damit sich Zettel nicht überdecken */
  function frei(x: number, i: number) { for (let d = 0; d < 10; d += 0.25) for (const v of [x + d, x - d]) if (Math.abs(v) <= 4.7 && w.zettel.every((q, j) => j === i || !q.hang || Math.abs(q.x - v) > 1.85)) return v; return x; }
  const sage = (i: number) => { const q = w.zettel[i]; $('zettel-text').textContent = q.hang ? `${q.name} hängt um ${uhrzeit(q.x)} Uhr am Tagesfaden.` : `${q.name} liegt auf der Fläche.`; };
  let vorher = w.zettel;
  hoere('zettel', (l) => { l.forEach((q, i) => { knoepfe[i].textContent = q.hang ? `${uhrzeit(q.x)} Uhr` : 'liegt'; if (q.hang !== vorher[i].hang) sage(i); }); vorher = l; bild(1, l.some((q) => q.hang) ? '2-faden' : '2-flaeche'); }, true);

  // 3
  SAETZE.forEach((d, i) => { const k = document.createElement('button'); k.type = 'button'; k.textContent = d.satz; druck(k, false); k.addEventListener('click', () => setze('satz', { i, n: w.satz.n + 1 })); $('saetze').append(k); });
  let warte = 0;
  hoere('satz', ({ i }) => { [...$('saetze').children].forEach((k, j) => druck(k as HTMLElement, i === j)); clearTimeout(warte); const d = SAETZE[i]; warte = window.setTimeout(() => { $('satz-text').textContent = `${d.art}: ${d.titel}. ${d.zeilen.join(', ')}.${w.netz ? '' : ' Ohne Netz.'}`; }, 700); });
  $('stecker').addEventListener('click', () => setze('netz', !w.netz));
  hoere('netz', (v) => { druck($('stecker'), !v); $('stecker').textContent = v ? 'Netzwerkstecker ziehen' : 'Wieder einstecken'; $('satz-text').textContent = v ? 'Netz ist wieder da. Für die KI ändert das nichts.' : 'Netz ist weg. Tipp einen Satz an, es geht trotzdem.'; bild(2, v ? '3-rechner' : '3-ohne-netz'); });

  // 4
  const brief = $<HTMLInputElement>('brieftext'), bk = $<HTMLButtonElement>('brief-knopf'), bz = $('brief-zurueck'); let offen = false;
  setze('brieftext', brief.value);
  brief.addEventListener('input', () => { setze('brieftext', brief.value); if (w.brief !== 'offen') setze('brief', 'offen'); bk.disabled = !brief.value.trim(); });
  bk.addEventListener('click', async () => {
    if (w.brief === 'offen') setze('brief', 'vorschau'); else if (w.brief === 'vorschau') setze('brief', 'durch');
    else { offen = !offen; if (offen) { $('chiffre-titel').textContent = 'Mit deinem Schlüssel geöffnet'; $('chiffre-text').textContent = await entschluessle(w.chiffre); } else { $('chiffre-titel').textContent = 'Das liegt beim Server'; $('chiffre-text').textContent = w.chiffre; } bk.textContent = offen ? 'Wieder zuschließen' : 'Mit deinem Schlüssel öffnen'; }
  });
  bz.addEventListener('click', () => { setze('brief', 'offen'); bk.focus(); });
  hoere('brief', async (v) => {
    offen = false; bz.hidden = v === 'offen'; bz.textContent = v === 'durch' ? 'Neuer Brief' : 'Zurück'; $('chiffre').hidden = v !== 'durch'; bild(3, v === 'offen' ? '4-offen' : v === 'vorschau' ? '4-vorschau' : '4-durch');
    if (v === 'offen') { bk.textContent = 'Ans Tor schieben'; $('brief-text').textContent = 'Der Text bleibt in deinem Browser. Diese Vorführung sendet nichts.'; }
    if (v === 'vorschau') { bk.textContent = 'Freigeben'; $('brief-text').textContent = `Vorschau, genau das geht raus: „${w.brieftext}“`; }
    if (v === 'durch') {
      if (!kannVerschluesseln()) { bk.textContent = 'Mit deinem Schlüssel öffnen'; bk.disabled = true; $('chiffre-text').textContent = 'Dein Browser erlaubt hier keine Verschlüsselung. Öffne die Seite über https.'; return; }
      const c = await verschluessle(w.brieftext); setze('chiffre', c); $('chiffre-titel').textContent = 'Das liegt beim Server'; $('chiffre-text').textContent = c; bk.textContent = 'Mit deinem Schlüssel öffnen';
      $('brief-text').textContent = 'Eben in deinem Browser mit AES-GCM (256 Bit) verschlüsselt. Der Schlüssel bleibt in diesem Tab.';
    }
  });

  // 5
  PERSONEN.forEach((n, i) => { const l = document.createElement('label'), r = document.createElement('input'); r.type = 'radio'; r.name = 'person'; r.checked = !i; r.addEventListener('change', () => setze('wahl', i)); l.append(r, n); $('personen').append(l); });
  const regler = $<HTMLInputElement>('naehe'), wort = (v: number) => (v > 0.75 ? 'sitzt ganz nah und ist laut' : v > 0.45 ? 'ist gut zu hören' : v > 0.2 ? 'ist leise' : 'ist kaum zu hören');
  const tisch = (t: string) => { $('tisch-text').textContent = t; };
  const zeige = () => { regler.value = String(Math.round((1 - w.naehe[w.wahl]) * 100)); $('naehe-name').textContent = `Abstand von ${PERSONEN[w.wahl]}`; regler.setAttribute('aria-valuetext', `${PERSONEN[w.wahl]} ${wort(w.naehe[w.wahl])}`); };
  regler.addEventListener('input', () => setze('naehe', w.naehe.map((v, i) => (i === w.wahl ? 1 - +regler.value / 100 : v))));
  hoere('naehe', () => { zeige(); tisch(`${PERSONEN[w.wahl]} ${wort(w.naehe[w.wahl])}.`); });
  hoere('wahl', (i) => { ($('personen').querySelectorAll('input')[i] as HTMLInputElement).checked = true; zeige(); }); zeige();
  $('ton').addEventListener('click', () => (w.ton ? tonAus() : tonAn()));
  hoere('ton', (v) => { druck($('ton'), v); $('ton').textContent = v ? 'Ton aus' : 'Zuhören'; if (!v) setze('fluestern', false); $<HTMLButtonElement>('fluestern').disabled = !v; });
  $('fluestern').addEventListener('click', () => setze('fluestern', !w.fluestern));
  hoere('fluestern', (v) => { druck($('fluestern'), v); if (v) tisch(`Du flüsterst mit ${PERSONEN[w.wahl]}. Die anderen sehen das, hören aber nichts.`); else if (w.ton) tisch('Alle hören wieder alles.'); });
  document.querySelectorAll<HTMLElement>('[data-knoten]').forEach((k) => k.addEventListener('click', () => { const l = w.knoten.length >= 5 ? [] : w.knoten; setze('knoten', [...l, k.dataset.knoten as Knotenart]); tisch(`Knoten geknüpft: ${w.knoten.join(', ')}.`); }));

  // 6
  const plan = [...$('planliste').querySelectorAll('button')];
  plan.forEach((k, i) => k.addEventListener('click', () => setze('plan', w.plan === i ? -1 : i)));
  hoere('plan', (p) => plan.forEach((k, i) => { k.setAttribute('aria-expanded', String(i === p)); $(`p${i}`).hidden = i !== p; }));

  // 7
  hoere('post', (v) => bild(6, v === 'erfolg' ? '7-zu' : '7-post'));
  hoere('ordnung', (v) => bild(0, v ? '1-ordnung' : '1-chaos'));
}
/** Standbild der ruhigen Fassung wechseln */
const ALT: Record<string, string> = {
  '1-ordnung': 'Dieselben Dinge liegen in geraden Reihen. Dazwischen schreibt der rote Faden das Wort ordo.', '2-faden': 'Zwei Zettel hängen mit Klammern am roten Faden vor dem Tisch.', '3-ohne-netz': 'Das Netzkabel ist gezogen, der Rechner gibt trotzdem ein Blatt aus.',
  '4-vorschau': 'Der Brief steht lesbar auf einem Pult vor dem geschlossenen Tor.', '4-durch': 'Der Brief ist durch das Tor, aus dem Serverschrank kommt ein Streifen mit Zeichensalat.', '7-zu': 'Der Umschlag ist zu und mit rotem Faden verschnürt.',
};
const erstes = new Map<number, string>();
function bild(i: number, name: string) { const b = document.getElementById(`bild-${i}`) as HTMLImageElement, neu = `./bilder/${name}.webp`; if (!erstes.has(i)) erstes.set(i, b.alt); if (b.getAttribute('src') === neu) return; b.src = neu; b.alt = ALT[name] ?? erstes.get(i)!; }
