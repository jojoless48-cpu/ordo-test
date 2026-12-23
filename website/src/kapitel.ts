/** Bedienung im HTML. Kennt die 3D-Welt nicht, nur den gemeinsamen Zustand. */
import { entschluessle, kannVerschluesseln, verschluessle } from './krypto';
import { tonAn, tonAus } from './ton';
import { oeffne, schliesse, vergiss } from './tresor';
import { EINBLICK, hoere, PERSONEN, SAETZE, setze, uhrzeit, w, type Knotenart } from './zustand';
const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const druck = (e: HTMLElement, v: boolean) => e.setAttribute('aria-pressed', String(v));
const FARBEN = ['var(--himmel)', '#EFF2F3', 'var(--butter)', 'var(--rose)', 'var(--salbei)'];

/** Verbietet der Browser dieser Seite wirklich, mit fremden Adressen zu reden? Die Adresse gibt es absichtlich nicht (.invalid). */
function versucheFremd() {
  return new Promise<boolean>((fertig) => {
    const ja = (e: SecurityPolicyViolationEvent) => { if (e.blockedURI.includes('ordo-probe')) ende(true); }, ende = (v: boolean) => { document.removeEventListener('securitypolicyviolation', ja); fertig(v); };
    document.addEventListener('securitypolicyviolation', ja); fetch('https://ordo-probe.invalid/').catch(() => setTimeout(() => ende(false), 200));
  });
}
export function kapitel() {
  // 1
  $('ziehen').addEventListener('click', () => setze('ordnung', !w.ordnung));
  hoere('ordnung', (v) => { $('ziehen').textContent = v ? 'Wieder mischen' : 'Am Faden ziehen'; $('ordnung-text').textContent = v ? 'Unyo kommt von unio, Latein für Einheit.' : 'Gemacht für Selbstständige und kleine Firmen.'; });

  // 2
  const knoepfe = w.zettel.map((z, i) => {
    const li = document.createElement('li'), k = document.createElement('button'), s = document.createElement('span'); k.type = 'button'; k.style.setProperty('--f', FARBEN[i]); k.append(s, z.name); li.append(k); $('zettel').append(li);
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
  SAETZE.forEach((d, i) => { const k = document.createElement('button'); k.type = 'button'; k.textContent = `„${d.satz}“`; druck(k, false); k.addEventListener('click', () => setze('satz', { i, n: w.satz.n + 1 })); $('saetze').append(k); });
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
      setze('protokoll', [...w.protokoll, `${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`]); const li = document.createElement('li'); for (const t of [w.protokoll.at(-1)!, `Brief, ${w.brieftext.length} Zeichen`, 'von dir freigegeben']) { const s = document.createElement('span'); s.textContent = t; li.append(s); } $('protokoll-liste').prepend(li); while ($('protokoll-liste').children.length > 3) $('protokoll-liste').lastChild!.remove(); $('protokoll').hidden = false;
      if (!kannVerschluesseln()) { bk.textContent = 'Mit deinem Schlüssel öffnen'; bk.disabled = true; $('chiffre-text').textContent = 'Dein Browser erlaubt hier keine Verschlüsselung. Öffne die Seite über https.'; return; }
      const c = await verschluessle(w.brieftext); setze('chiffre', c); $('chiffre-titel').textContent = 'Das liegt beim Server'; $('chiffre-text').textContent = c; bk.textContent = 'Mit deinem Schlüssel öffnen';
      $('brief-text').textContent = 'Eben in deinem Browser mit AES-GCM (256 Bit) verschlüsselt. Der Schlüssel bleibt in diesem Tab.';
    }
  });

  // Tresor
  const losung = $<HTMLInputElement>('losung'), notiz = $<HTMLInputElement>('notiz'), tk = $<HTMLButtonElement>('tresor-knopf'), sagT = (t: string) => { $('tresor-text').textContent = t; };
  setze('notiz', notiz.value); notiz.addEventListener('input', () => setze('notiz', notiz.value));
  const offen2 = () => { vergiss(); setze('tresor', 'offen'); losung.value = ''; };
  $('tresor-neu').addEventListener('click', () => { offen2(); sagT('Der Tresor ist wieder leer. Der alte Inhalt und sein Schlüssel sind weg.'); notiz.focus(); });
  $('tresor-form').addEventListener('submit', async (e) => {
    e.preventDefault(); if (w.tresor === 'rechnet') return; const war = w.tresor, p = losung.value;
    if (!kannVerschluesseln()) return sagT('Dein Browser erlaubt hier keine Verschlüsselung. Öffne die Seite über https.');
    if (!p || (war === 'offen' && !notiz.value.trim())) { sagT(p ? 'Schreib erst etwas auf den Zettel.' : 'Trag ein Passwort ein.'); (p ? notiz : losung).focus(); return; }
    setze('tresor', 'rechnet'); sagT('Der Schlüssel wird berechnet. Das dauert mit Absicht.');
    try {
      if (war === 'offen') { const { platte, sekunden } = await schliesse(notiz.value, p); setze('platte', platte); losung.value = ''; setze('tresor', 'zu'); const s = Math.max(0.1, sekunden).toFixed(1).replace('.', ','); sagT(`Zu. Den Schlüssel zu berechnen hat ${s} Sekunden gedauert. So viel kostet auch jeder Rateversuch. In Unyo ist es noch mehr Arbeit.`); }
      else { const t = await oeffne(p); if (t === null) { setze('tresor', 'zu'); setze('falsch', w.falsch + 1); sagT('Falsches Passwort, der Tresor bleibt zu. Einen zweiten Weg hinein gibt es nicht.'); losung.select(); } else { notiz.value = t; setze('notiz', t); offen2(); sagT(`Offen. Auf dem Zettel steht: „${t}“`); } }
    } catch { setze('tresor', war); sagT('Das hat dein Browser nicht geschafft. Lade die Seite neu und versuch es noch einmal.'); }
  });
  hoere('tresor', (v) => { const zu = v === 'zu', r = v === 'rechnet'; tk.disabled = r; notiz.disabled = v !== 'offen'; if (r) return; $('notiz-feld').hidden = zu; $('platte').hidden = $('tresor-neu').hidden = !zu; $('platte-text').textContent = w.platte; $('losung-titel').textContent = zu ? 'Passwort zum Öffnen' : 'Denk dir ein Passwort aus'; tk.textContent = zu ? 'Aufschließen' : 'Zuschließen'; bild(4, zu ? '5-tresor-zu' : '5-tresor'); });

  // Wer sieht was
  const tafel = $<HTMLTableElement>('einblick-tafel'), SICHT = ['Du siehst alles, sobald du mit deinem Passwort aufgeschlossen hast.', 'Wir sehen keine Inhalte. Mit Konto kennen wir deine E-Mail-Adresse und sehen, wann und von wo du online bist oder anrufst, wie viele Einträge du hast und mit wem du teilst.', 'Dein Mailanbieter kann normale Mails lesen und sieht, wann du sie abholst. Das ist bei normalen Mails immer so.', 'Wer im selben WLAN sitzt, sieht, dass Daten fließen, aber nicht was darin steht.'];
  const wk = [...tafel.tHead!.querySelectorAll('th')].map((th, i) => { const k = document.createElement('button'); k.type = 'button'; k.append(...th.childNodes); th.append(k); k.addEventListener('click', () => { setze('wer', i); $('einblick-text').textContent = SICHT[i]; }); return k; });
  hoere('wer', (i) => { bild(5, ['6-einblick', '6-wir', '6-anbieter', '6-wlan'][i]); wk.forEach((k, j) => druck(k, i === j)); [...tafel.tBodies[0].rows].forEach((z) => [...z.cells].slice(1).forEach((c, j) => c.classList.toggle('an', i === j))); $('einblick-text').textContent = SICHT[i]; }); wk.forEach((k, j) => druck(k, j === 0)); [...tafel.tBodies[0].rows].forEach((z, i) => { z.cells[1].classList.add('an'); z.dataset.stufen = EINBLICK[i].join(''); });
  $('pruef-knopf').addEventListener('click', async () => {
    const namen = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].map((e) => new URL(e.name, location.href)).filter((u) => /^http/.test(u.protocol)), fremd = [...new Set(namen.map((u) => u.host).filter((h) => h !== location.host))];
    let ablage = 0; try { ablage = localStorage.length + sessionStorage.length; } catch { /* gesperrt = leer */ } const kekse = document.cookie ? document.cookie.split(';').length : 0;
    const gesperrt = await versucheFremd();
    $('befund').replaceChildren(...[`${namen.length} Dateien geladen, ${fremd.length ? `davon einige von ${fremd.join(', ')}` : `alle von ${location.host}`}.`, `Cookies: ${kekse || 'keine gefunden'}.`, `Im Browser abgelegt: ${ablage || 'nichts'}.`, gesperrt ? 'An eine fremde Adresse senden: vom Browser verboten.' : 'An eine fremde Adresse senden: kam nicht an, aber dein Browser hat kein Verbot gemeldet.', 'Am Rechner kannst du gegenprüfen: F12, Reiter „Netzwerk“, Seite neu laden.'].map((t) => { const li = document.createElement('li'); li.textContent = t; return li; })); $('befund').hidden = false;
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
  hoere('post', (v) => bild(8, v === 'erfolg' ? '9-zu' : '9-post'));
  hoere('ordnung', (v) => bild(0, v ? '1-ordnung' : '1-chaos'));
}
/** Standbild der ruhigen Fassung wechseln */
const ALT: Record<string, string> = {
  '1-ordnung': 'Dieselben Dinge liegen in geraden Reihen. Dazwischen schreibt der rote Faden das Wort ordo.', '2-faden': 'Zwei Zettel hängen mit Klammern am roten Faden vor dem Tisch.', '3-ohne-netz': 'Das Netzkabel ist gezogen, der Rechner gibt trotzdem ein Blatt aus.',
  '4-vorschau': 'Der Brief steht lesbar auf einem Pult vor dem geschlossenen Tor.', '4-durch': 'Der Brief ist durch das Tor, aus dem Serverschrank kommt ein Streifen mit Zeichensalat.', '6-wir': 'Vier der fünf Karten zeigen nur Zeichensalat und ein Schloss. Die Karte mit der Uhr ist halb gedreht.', '6-anbieter': 'Die Mail ist lesbar, die Uhr halb gedreht, die anderen Karten zeigen nur Zeichensalat.', '6-wlan': 'Alle Karten zeigen Zeichensalat, nur die mit der Uhr ist halb gedreht.', '5-tresor-zu': 'Der Tresor ist zu. Vor ihm liegt ein Streifen mit Zeichensalat.', '9-zu': 'Der Umschlag ist zu und mit rotem Faden verschnürt.',
};
const erstes = new Map<number, string>();
function bild(i: number, name: string) { const b = document.getElementById(`bild-${i}`) as HTMLImageElement, neu = `./bilder/${name}.webp`; if (!erstes.has(i)) erstes.set(i, b.alt); if (b.getAttribute('src') === neu) return; b.src = neu; b.alt = ALT[name] ?? erstes.get(i)!; }
