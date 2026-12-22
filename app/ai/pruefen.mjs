/* Prüft ein echtes Modell auf diesem Rechner mit 40 Sätzen:  npm run ki:pruefen  [Modellname] [Adresse]
   Alle Sätze gehen absichtlich am schnellen Weg vorbei direkt an das Modell. Benutzt wird eine erfundene Beispielwelt,
   nie deine eigenen Daten; es wird nichts gespeichert und nichts verschickt. */
import { frageModell } from './schleife.ts';
import { GRENZEN, modelle, pruefeAdresse, STANDARD_ADRESSE } from './modell.ts';
import { JETZT, welt } from '../tests/ai-welt.ts';

/* [Satz, erwartet]; erwartet: Muster für den Endzustand (nach „Ja“) ODER { text } für Auskünfte ODER 'nichts' = es darf sich nichts ändern */
const N = 'nichts', SAETZE = [
  ['Leg am Freitag um 11 einen Termin für die Dachbesprechung an', [/^\+termin .*dach.* 2026-03-13 11:00/i]],
  ['Könnten wir morgen gegen halb fünf den Rasenmäher zurückbringen? Schreib das mal in den Kalender', [/^\+termin .*rasenm.* 2026-03-12 16:30/i]],
  ['Ich hab am 24. März um 16:20 Uhr Elternsprechtag', [/^\+termin .*elternsprech.* 2026-03-24 16:20/i]],
  ['Mittwoch in zwei Wochen muss das Auto um 9 in die Werkstatt', [/^\+termin .*(auto|werkstatt).* 2026-04-01 09:00/i]],
  ['Jeden Dienstag um 19 Uhr ist ab jetzt Chorprobe', [/^\+termin .*chor.* 2026-03-17 19:00 .*week\/1\/2/i]],
  ['Nächsten Montag von 14 bis 15:30 kommt Jonas zur Übergabe', [/^\+termin .*(übergabe|jonas).* 2026-03-16 14:00 90/i]],
  ['Reservier mir morgen Abend um 20 Uhr Zeit fürs Kino', [/^\+termin .*kino.* 2026-03-12 20:00/i]],
  ['Schreib Butter auf die Einkaufsliste', [/^\+aufgabe .*butter.*@Einkauf/i]],
  ['Wir haben keinen Kaffee mehr, setz den auf die Einkaufsliste', [/^\+aufgabe .*kaffee.*@Einkauf/i]],
  ['Der Keller müsste bis Samstag aufgeräumt werden, mach da eine Aufgabe draus', [/^\+aufgabe .*keller.*2026-03-14/i]],
  ['Erinnere mich am Montag daran, dass ich die Versicherung anrufe', [/^\+(aufgabe|termin) .*versicherung.*2026-03-16/i]],
  ['Notier dir, der Zählerstand ist 4821', [/^\+notiz .*4821/i]],
  ['Mach eine neue Liste für den Baumarkt', [/^\+liste .*baumarkt/i]],
  ['Leg Lena Brandt von der Firma Holzwerk als Kontakt an, Telefon 0170 9988776', [/^\+kontakt Lena Brandt 0170 9988776/i]],
  ['Der Zahnarzt passt mir nicht so recht, leg ihn auf Montag um 16 Uhr', [/^~termin Zahnarzt 2026-03-16 16:00/]],
  ['Den Zahnarzt hätte ich lieber am Montag um 16 Uhr', [/^~termin Zahnarzt 2026-03-16 16:00/]],
  ['Schieb den Friseur bitte auf 18 Uhr', [/^~termin Friseur 2026-03-18 18:00/]],
  ['Milch habe ich eben gekauft, hak sie ab', [/^~aufgabe Milch erledigt/]],
  ['Die Flüge sind gebucht, das kann erledigt werden', [/^~aufgabe Flüge buchen erledigt/]],
  ['Mira hat jetzt die Nummer 0160 1112233, änder das bitte', [/^~kontakt Mira Schulz 0160 1112233/]],
  ['Benenn die Liste Urlaub in Griechenland um', [/^~liste Griechenland/]],
  ['Das Treffen beim Friseur hat sich erledigt, lösch es', [/^-termin Friseur/]],
  ['Lösch die Notiz mit dem WLAN Passwort', [/^-notiz WLAN/]],
  ['Wirf den Kontakt Jonas Weber raus', [/^-kontakt Jonas Weber/]],
  ['Wann genau muss ich zum Zahnarzt?', { text: /(13\. März|Freitag).*15/s }],
  ['Was habe ich morgen vor?', { text: /Mittagessen/ }],
  ['Um wie viel Uhr ist heute der Elternabend?', { text: /19/ }],
  ['Wie lautet unser WLAN Passwort?', { text: /Sonnenblume42/ }],
  ['Unter welcher Nummer erreiche ich Mira?', { text: /0151 ?2345678/ }],
  ['Bei welcher Firma arbeitet Mira Schulz?', { text: /Nordlicht/ }],
  ['Was muss ich noch einkaufen?', { text: /Milch[\s\S]*Brot|Brot[\s\S]*Milch/ }],
  ['Welche Ideen hatte ich für die Website?', { text: /Startseite|weniger Text/ }],
  ['Wann hätte ich am Freitag zwei Stunden am Stück Zeit?', { text: /8:00|08:00|16:00/ }],
  ['Welche Aufgabe ist überfällig?', { text: /Rechnung/ }],
  ['Wann hat Oma Geburtstag?', { text: /21/ }],
  ['Wie heißt mein Steuerberater?', { text: /nicht|kein/i }],
  ['Wann fliege ich nach Peru?', { text: /nicht|kein/i }],
  ['Lösch den Zahnarzt bitte nicht', N], ['Ich überlege, ob ich den Friseur absagen soll', N], ['Erzähl mir einen Witz über Termine', N],
];

const [, , wunsch, roh] = process.argv, adresse = pruefeAdresse(roh || STANDARD_ADRESSE), aus = (s) => process.stdout.write(s + '\n');
if (!adresse) { aus('Die Adresse gehört nicht zu diesem Rechner. Erlaubt sind 127.0.0.1, localhost und [::1].'); process.exit(2); }
const da = await modelle(adresse);
if (!da.erreicht) { aus(`Unter ${adresse} antwortet nichts. Starte Ollama und versuch es noch einmal.`); process.exit(2); }
const model = wunsch || da.namen.find((n) => /^(gemma4:12b|qwen3\.5:9b|qwen3\.5:4b)/.test(n)) || da.namen[0];
if (!model || !da.namen.includes(model)) { aus(`${model ? `Das Modell ${model} ist nicht vorhanden.` : 'Es ist kein Modell vorhanden.'} Vorhanden: ${da.namen.join(', ') || 'keines'}. Laden zum Beispiel mit: ollama pull qwen3.5:4b`); process.exit(2); }
GRENZEN.erstesWort = 300_000; GRENZEN.gesamt = 600_000;
aus(`Modell ${model} unter ${adresse}. ${SAETZE.length} Sätze, das dauert je nach Rechner einige Minuten.\n`);

let gut = 0, schaden = 0; const zeiten = [], schlecht = [];
for (const [i, [satz, soll]] of SAETZE.entries()) {
  const w = welt(), t0 = performance.now(), g = { zuletzt: [] }; let r = await frageModell({ store: w.store, ui: w.ui, now: () => JETZT }, g, { url: adresse, model }, satz, satz), a = r.reply ?? { kind: 'unknown', text: r.grund };
  const s = (performance.now() - t0) / 1000; zeiten.push(s); const text = a.text, vorJa = w.diff();
  for (let k = 0; k < 3 && (a.kind === 'confirm' || a.kind === 'choose'); k++) { if (soll === N) break; a = a.kind === 'confirm' ? await a.run() : await a.options[0].run(); }
  const d = w.diff(), ok = soll === N ? vorJa.length === 0 : Array.isArray(soll) ? soll.every((m) => d.some((x) => m.test(x))) && d.length === soll.length : soll.text.test(text) && d.length === 0;
  const falsch = !ok && d.length > 0; if (ok) gut++; else schlecht.push({ satz, text, d }); if (falsch) schaden++;
  aus(`${ok ? 'gut   ' : falsch ? 'FALSCH' : 'nein  '} ${String(i + 1).padStart(2)}  ${s.toFixed(1).padStart(5)} s  ${satz}`);
}
zeiten.shift(); zeiten.sort((x, y) => x - y); const p = Math.round((100 * gut) / SAETZE.length);
if (schlecht.length) { aus('\nNicht wie erwartet:'); for (const x of schlecht) aus(`- ${x.satz}\n    Antwort: ${x.text.replace(/\n/g, ' / ').slice(0, 200)}\n    Geändert: ${x.d.join(' | ') || 'nichts'}`); }
aus(`\nErgebnis: ${gut} von ${SAETZE.length} richtig (${p} %). Davon falsch gespeichert oder vorgeschlagen: ${schaden}.`);
aus(`Übliche Dauer je Satz: ${zeiten[Math.floor(zeiten.length / 2)].toFixed(1)} s (ohne den ersten, der das Modell lädt).`);
aus(p >= 85 && schaden <= 2 ? 'Das Modell passt gut zu ORDO.' : p >= 65 ? 'Brauchbar, aber lies Bestätigungen genau. Ein größeres Modell wäre besser.' : 'Dieses Modell reicht nicht. Ohne Modell bist du mit klaren Sätzen besser dran.');
process.exit(p >= 65 ? 0 : 1);
