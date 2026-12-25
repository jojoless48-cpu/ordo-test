/* Absicht: Was will der Satz? Kennt Wörter und Satzbau, aber keine gespeicherten Daten und keine Oberfläche.
   Reihenfolge: ausdrücklicher Inhalt („Notiz: …“) → Höflichkeit weg → nichts zu tun? → Frage? → Befehl? → bloße Angabe. */
import { key, tokens, W, wortlaut, type Tok } from './text.js';
import { zeit, type Zeit } from './zeit.js';
import { verboten, willSenden } from './grundsaetze.js';

export type Art = 'termin' | 'aufgabe' | 'notiz' | 'liste' | 'kontakt';
export interface ListeRef { name: string | null; neu?: boolean }           // null = „die Liste“ ohne Namen
interface Ziel { worte: Tok[]; art?: Art; liste?: ListeRef; z?: Zeit; alle?: boolean }
export type Absicht =
  | { a: 'nichts'; text: string }
  | { a: 'hilfe' } | { a: 'rueckgaengig' } | { a: 'wiederholen' }
  | { a: 'anlegen'; art: Exclude<Art, 'kontakt' | 'liste'> | null; text: string; z: Zeit; liste?: ListeRef; erinnern?: boolean; tun?: boolean }
  | { a: 'liste'; name: string; punkte: string[] }
  | { a: 'punkte'; liste: ListeRef; punkte: string[]; z: Zeit }
  | { a: 'kontakt'; name: string; phone?: string; email?: string; firm?: string; met?: string; neu: boolean }
  | { a: 'abhaken'; ziel: Ziel; offen: boolean; vorsichtig?: boolean }
  | { a: 'verschieben'; ziel: Ziel; nach: Zeit }
  | { a: 'loeschen'; ziel: Ziel }
  | { a: 'umbenennen'; ziel: Ziel; neu: string }
  | { a: 'ergaenzen'; ziel: Ziel; text: string }
  | { a: 'dauer'; ziel: Ziel; mins: number; rel?: 1 | -1 }
  | { a: 'anruf'; worte: Tok[]; fragen?: boolean }
  | { a: 'zeigen'; was: 'flaeche' | 'kalender' | 'kontakte' | 'einstellungen'; z: Zeit }
  | { a: 'agenda'; z: Zeit; was: 'alles' | 'termine' | 'aufgaben'; worte: Tok[]; zahl?: boolean }
  | { a: 'offen'; liste?: ListeRef; ueberfaellig?: boolean }
  | { a: 'frei'; z: Zeit }
  | { a: 'wann'; worte: Tok[]; naechster?: boolean }
  | { a: 'datum'; z: Zeit; uhr: boolean }
  | { a: 'wer'; worte: Tok[]; feld?: 'phone' | 'email' | 'firm' }
  | { a: 'inhalt'; liste: ListeRef }
  | { a: 'suche'; worte: Tok[]; art?: Art; offenGefragt?: boolean };
/** sicher = eindeutig genug, um auch dann ohne Modell zu handeln, wenn eines da ist */
export interface Verstanden { absicht: Absicht; sicher: boolean }

/* ---------- Wörterbuch ---------- */
const ARTIKEL = W('nen ne ner nem der die das den dem des ein eine einen einem einer eines mein meine meinen meinem meiner unser unsere unseren unserem unserer dein deine');
const FUELL = W('bitte mal eben kurz schnell doch noch einfach gerade gern gerne danke dann auch mir uns wieder nochmal jetzt unbedingt endlich');
const VORSPANN = W('hey hallo hi he ok okay also ja so ordo unyo du bitte und dann ach äh ähm hm mal ach nee nein');
const TYP = new Map<string, Art>(([['termin', 'termin termine termins treffen meeting besprechung verabredung ereignis'], ['aufgabe', 'aufgabe aufgaben todo todos to-do to-dos punkt task'], ['notiz', 'notiz notizen zettel notitz'], ['liste', 'liste listen einkaufsliste'], ['kontakt', 'kontakt kontakte kontakten adresse']] as [Art, string][]).flatMap(([a, l]) => [...W(l)].map((w) => [w, a] as [string, Art])));
/** Wörter, die nur die Art nennen und im Titel nichts verloren haben */
const TYPWORT = W('termin termine aufgabe aufgaben todo todos to-do notiz notizen zettel kontakt kontakte liste punkt task notitz');
const V = {
  anlegen: W('erstelle erstell erstellen leg lege trag trage notier notiere schreib schreibe füge füg speicher speichere plane plan setz setze pack packe merk merke mach mache nimm neu neue neuer neues neuen mache tu reservier reserviere buche blocke blockier blockiere halt halte'),
  anlegenEnde: W('eintragen anlegen erstellen hinzufügen notieren aufschreiben vormerken speichern draufschreiben draufsetzen reinschreiben einplanen'),
  partikel: W('an ein auf hinzu drauf rein dazu vor ab zu um weg raus fest'),
  loeschen: W('lösch lösche löschen entferne entfern entfernen storniere storniern stornieren wirf schmeiß schmeisse canceln cancel cancle'),
  loeschenEnde: W('löschen entfernen stornieren absagen canceln wegmachen rauswerfen streichen wegwerfen'),
  haken: W('hak hake abhaken erledige streich streiche'), hakenEnde: W('abhaken streichen'),
  schieben: W('verschieb verschiebe verschieben verleg verlege verlegen schieb schiebe schieben verschiebt'), schiebenEnde: W('verschieben verlegen schieben legen umlegen vorziehen'),
  aendern: W('ändere änder ändern korrigiere korrigier'),
  nennen: W('benenne benenn nenn nenne umbenennen'),
  laenger: W('verlänger verlängere verlängern'), kuerzer: W('kürz kürze kürzen verkürze verkürz verkürzen'),
  suchen: W('such suche suchen find finde finden'), zeigen: W('zeig zeige zeigen öffne öffnen öffn'),
  rufen: W('ruf rufe'),
};
const FRAGEWORT = W('was wann wo wer wie wieviel wieviele welche welcher welches welchen wem wen woher wohin warum wieso weshalb');
const FRAGEVERB = W('hab habe haben hast bin ist sind gibt steht stehen liegt kommt war passt weißt geht muss');
const NEIN = W('nicht nichts kein keine keinen keinem keiner nie niemals'), PRONOMEN = W('das den die ihn sie es dem ihm dies dieses diesen');
const WENN = W('wenn falls sobald sofern außer nachdem weil obwohl damit bevor');
const FINIT = W('ist sind war waren wird werden würde hat hatte hatten haben habe hab geht ging gehen kann konnte könnte soll sollte sollen will wollte mag möchte weiß glaube denke finde fühle bin wäre gibt heißt regnet scheint muss müssen fängt beginnt startet fällt sag sage ansteht hält passt sieht arbeitet überlege muss sagt sagte meint meinte schläft schlief nervt freue kommt kam');
const PARTIZIP = (t: string) => /^(?:an|ab|auf|aus|ein|mit|weg|zu|nach|vor|raus|rein|hin|her|um)?ge[a-z]{3,}(?:t|en)$/.test(t) || W('erledigt bezahlt verschickt besorgt fertig telefoniert besprochen verloren vergessen erreicht verpasst bekommen').has(t);
const INFINITIV = (t: Tok | undefined) => !!t && t.art === 'wort' && t.raw[0] === t.raw[0]!.toLowerCase() && /(?:en|ern|eln|tun|sein)$/.test(t.t) && t.t.length > 3 && !NEIN.has(t.t) && !W('morgen gestern einen meinen deinen seinen ihren unseren diesen jeden allen').has(t.t);
const TELEFON = /(?<![\d.:])(?:\+|00)?\d[\d\s/()\-]{5,}\d(?![\d.:])/g;

const gross = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const ohneArtikel = (ts: Tok[]) => { let i = 0; while (i < ts.length - 1 && ARTIKEL.has(ts[i]!.t)) i++; return ts.slice(i); };
const inhaltlich = (ts: Tok[]) => ts.filter((t) => t.art !== 'zeichen');

/** „auf die Einkaufsliste“, „von der Liste Urlaub“: wo steht der Bezug auf eine Liste, und welche ist es */
function listeIn(ts: Tok[]): { von: number; bis: number; ref: ListeRef; prep: string } | null {
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i]!.t; if (!t.endsWith('liste') && t !== 'listen') continue;
    let a = i; while (a > 0 && ARTIKEL.has(ts[a - 1]!.t)) a--;
    const neu = false, prep = a > 0 && W('auf in zu von zur aus vom an zum').has(ts[a - 1]!.t) ? ts[a - 1]!.t : ''; if (prep) a--;
    if (t !== 'liste') return { von: a, bis: i + 1, ref: { name: ts[i]!.raw }, prep: prep || '' };
    /* Name dahinter: „auf die Liste Urlaub“ – nur ein großgeschriebenes Wort oder etwas in Anführungszeichen */
    const f = ts[i + 1];
    if (f && prep && f.art === 'wort' && /\p{Lu}/u.test(f.raw[0]!) && (i + 2 >= ts.length || !W('und').has(ts[i + 2]!.t))) return { von: a, bis: i + 2, ref: { name: f.raw, neu }, prep };
    if (f && prep && f.art === 'wort' && i + 2 === ts.length && ts[i]!.t === 'liste' && !V.partikel.has(f.t) && !FUELL.has(f.t) && !INFINITIV(f) && !FINIT.has(f.t)) return { von: a, bis: i + 2, ref: { name: f.raw }, prep };
    /* Name davor: „auf die Urlaub Liste“ */
    if (prep && i - 1 > a && !ARTIKEL.has(ts[i - 1]!.t)) return { von: a, bis: i + 1, ref: { name: ts[i - 1]!.raw }, prep };
    return { von: a, bis: i + 1, ref: { name: null }, prep };
  }
  return null;
}
/** „Milch, Eier und Brot“ → drei Punkte; „Angebot schreiben und verschicken“ bleibt einer */
export function punkteAus(src: string, ts: Tok[]): string[] {
  const teile: Tok[][] = [[]]; let komma = false;
  for (const t of ts) if (t.raw === ',' || t.raw === ';' || t.t === 'und' || t.raw === '&' || t.raw === '+') { komma ||= t.raw === ',' || t.raw === ';'; teile.push([]); } else teile.at(-1)!.push(t);
  const voll = teile.filter((x) => inhaltlich(x).length);
  const allein = voll.some((x, i) => i > 0 && x.length === 1 && INFINITIV(x[0]!) && voll[i - 1]!.length > 1 && INFINITIV(voll[i - 1]!.at(-1))), lang = !komma && voll.some((x) => x.length > 3 && !INFINITIV(x.at(-1)));
  const g = voll.length > 1 && !allein && !lang ? voll : [ts];
  return g.map((x) => { let i = 0; while (i < x.length - 1 && (FUELL.has(x[i]!.t) || W('etwas ein eine einen den die das').has(x[i]!.t) && !INFINITIV(x.at(-1)))) i++; return gross(wortlaut(src, x.slice(i))); }).filter(Boolean);
}
/** „den Müll rauszubringen“ → „Müll rausbringen“; „ich Mira anrufe“ → „Mira anrufen“ */
function alsAufgabe(src: string, ts: Tok[]): string {
  let t = ts.filter((x, i) => !(i === 0 && x.t === 'dass') && !(x.t === 'ich' && i < 2) && !(x.raw === ',' && i === 0));
  t = t.slice(t.findIndex((x) => x.art !== 'zeichen')); if (!t.length) return '';
  if (t.length > 1 && W('muss soll sollte will möchte').has(t.at(-1)!.t)) t = t.slice(0, -1);
  while (t.length > 1 && FUELL.has(t[0]!.t)) t = t.slice(1);
  const l = t.at(-1)!, zu = t.at(-2);
  if (zu?.t === 'zu' && INFINITIV(l)) t = [...t.slice(0, -2), l];
  let s = wortlaut(src, INFINITIV(l) || /e$/.test(l.raw) && ts.some((x) => x.t === 'dass') ? ohneArtikel(t) : t);
  s = s.replace(/(?<=\s|^)(ab|an|auf|aus|ein|mit|nach|raus|rein|vor|weg|zurück|fertig|durch|hin|los|um)zu(\p{Ll}{3,}n)$/u, '$1$2');
  if (ts.some((x) => x.t === 'dass') && /\p{Ll}e$/u.test(s)) s += 'n';
  return gross(s);
}
function terminTitel(src: string, ts: Tok[]): string {
  let t = ohneArtikel(ts.filter((x, i) => !(FUELL.has(x.t) && (i === 0 || i === ts.length - 1))));
  while (t.length > 1 && (FUELL.has(t[0]!.t) || W('neuen neuer neues neue').has(t[0]!.t) || t[0]!.art === 'zeichen')) t = ohneArtikel(t.slice(1));
  if (t.length > 1 && TYPWORT.has(t[0]!.t)) {
    const r = t.slice(1);
    if (!W('mit').has(r[0]!.t)) t = W('beim bei zum zur für fürs wegen namens').has(r[0]!.t) ? ohneArtikel(r.slice(1)) : r.length && r[0]!.art === 'zeichen' ? r.slice(1) : r;
  }
  if (t.length > 1 && W('beim zum zur fürs').has(t[0]!.t)) t = ohneArtikel(t.slice(1));
  while (t.length > 1 && FUELL.has(t.at(-1)!.t)) t = t.slice(0, -1);
  return gross(wortlaut(src, t));
}

/* ---------- Hauptweg ---------- */
export function verstehe(src: string, jetzt: Date): Verstanden | null {
  const alle = tokens(src); if (!alle.some((t) => t.art !== 'zeichen')) return null;
  const frage = alle.some((t) => t.raw === '?');
  let ts = alle.slice(); while (ts.length && ts.at(-1)!.art === 'zeichen' && !/["“”»«)%€]/.test(ts.at(-1)!.raw)) ts.pop();
  const wo = (...x: string[]) => { const k = x.map(key); return ts.findIndex((t) => k.includes(t.t)); }, hat = (...x: string[]) => wo(...x) >= 0;
  const ja = (absicht: Absicht, sicher = true): Verstanden => ({ absicht, sicher });
  const Z = (x: Tok[]) => zeit(x, jetzt);

  /* 1. Ausdrücklicher Inhalt: „Notiz: …“, „Einkaufsliste: Milch, Eier“ – alles nach dem Doppelpunkt ist Inhalt, nie Befehl */
  const dp = ts.findIndex((t) => t.raw === ':');
  if (dp > 0 && dp <= 7) {
    const kopf = ts.slice(0, dp), rest = ts.slice(dp + 1), l = listeIn(kopf), art = kopf.map((t) => TYP.get(t.t)).find(Boolean);
    const kopfVerb = kopf.some((t) => V.loeschen.has(t.t) || V.haken.has(t.t) || V.schieben.has(t.t) || NEIN.has(t.t) || FRAGEWORT.has(t.t));
    if (rest.length && !kopfVerb) {
      const roh = src.slice(rest[0]!.a).trim();
      if (!l && kopf.length <= 2 && kopf.some((t) => W('einkauf einkaufen einkäufe').has(t.t))) return ja({ a: 'punkte', liste: { name: 'Einkauf' }, punkte: punkteAus(src, rest), z: Z([]) });
      if (l) { const neu = kopf.some((t) => W('neue neu leg erstelle erstell mach').has(t.t)); const name = l.ref.name ?? (wortlaut(src, kopf.slice(l.bis)) || null); if (neu && !name) return ja({ a: 'liste', name: gross(roh.replace(/[.!]$/, '')), punkte: [] }); return neu && name ? ja({ a: 'liste', name, punkte: punkteAus(src, rest) }) : ja({ a: 'punkte', liste: { name }, punkte: punkteAus(src, rest), z: Z([]) }); }
      if (art === 'notiz' || !kopf.some((t) => t.t === 'kalender') && kopf.some((t) => W('merk merke notier notiere schreib aufschreiben gedanke idee').has(t.t)) && art !== 'aufgabe' && art !== 'termin') return ja({ a: 'anlegen', art: 'notiz', text: kopf.some((t) => W('idee gedanke').has(t.t)) ? gross(wortlaut(src, ts)) : roh, z: Z([]) });
      if (art === 'kontakt') return kontakt(rest, true);
      if (art === 'aufgabe') { const z = Z(rest); return ja({ a: 'anlegen', art: 'aufgabe', text: alsAufgabe(src, z.rest), z }); }
      if (art === 'termin' || kopf.some((t) => t.t === 'kalender')) { const z = Z(rest); return ja({ a: 'anlegen', art: 'termin', text: terminTitel(src, z.rest), z }); }
    }
  }

  const nein = verboten(ts); if (nein) return ja({ a: 'nichts', text: nein });

  /* 2. Höflichkeit und Vorspann */
  let muss = false, hoeflich = false, erinnern = false, brauche = false, habe = false;
  const vorne = (...x: string[]) => x.every((y, i) => ts[i] && y.split('|').map(key).includes(ts[i]!.t));
  const ab = (n: number) => { ts = ts.slice(n); };
  for (let k = 0; k < 8 && ts.length; k++) {
    if (ts[0]!.art === 'zeichen' && !/["„“»«]/.test(ts[0]!.raw)) ab(1);
    else if (ts.length > 1 && VORSPANN.has(ts[0]!.t) && !vorne('ja|ok|okay', 'danke') && !(vorne('so') && ts[1]!.t === 'ein')) ab(1);
    else if (vorne('kannst|könntest|würdest|magst|kannste|willst', 'du')) { hoeflich = true; ab(2); }
    else if (vorne('kannst|kannste|könnten|kann') && ts.at(-1)!.t !== 'weg') { if (vorne('kann', 'man')) return ja({ a: 'hilfe' }); hoeflich = true; ab(1); }
    else if (vorne('ich|wir', 'möchte|will|würde|wollen|wollte|möchten', 'gern|gerne|bitte|noch')) { hoeflich = true; ab(3); }
    else if (vorne('können|könnten|wollen', 'wir') && [V.schiebenEnde, V.loeschenEnde, V.anlegenEnde].some((v) => v.has(ts.at(-1)!.t))) { hoeflich = true; ab(2); }
    else if (vorne('ich|wir', 'darf|dürfen|will|möchte', 'nicht', 'vergessen')) { muss = true; ab(4); }
    else if (vorne('ich|wir', 'möchte|will|würde|wollen|wollte|möchten')) { hoeflich = true; ab(2); }
    else if (vorne('ich|wir', 'muss|müssen|sollte|sollten|soll|darf', 'nicht|unbedingt|noch|auch|mal') && !vorne('ich|wir', 'darf|soll|muss', 'nicht') || vorne('ich|wir', 'muss|müssen|sollte|sollten')) { muss = true; ab(2); }
    else if (vorne('muss') && !frage) { muss = true; ab(1); }
    else if (vorne('ich|wir', 'brauche|brauchen|brauch')) { brauche = true; ab(2); }
    else if (vorne('erinner|erinnere|erinnre', 'mich|uns')) { erinnern = true; ab(2); if (vorne('bitte')) ab(1); }
    else if (vorne('vergiss|vergesse', 'nicht')) { muss = true; ab(2); }
    else if (vorne('denk|denke', 'dran|daran|bitte')) { muss = true; ab(2); }
    else if (vorne('nicht', 'vergessen')) { muss = true; ab(2); }
    else break;
  }
  if (hoeflich && ts.some((t) => t.t === 'erinnern') && ts.some((t) => W('mich uns').has(t.t))) { erinnern = true; ts = ts.filter((t) => !W('mich uns erinnern daran').has(t.t)); }
  if (!ts.length) return ja({ a: 'nichts', text: 'Hallo. Sag mir, was ich anlegen, ändern oder suchen soll.' });
  if (ts.length > 2 && ts.at(-1)!.t === 'vergessen' && ts.at(-2)!.t === 'nicht') { muss = true; ts = ts.slice(0, -2); }
  if (ts.length > 1 && W('bitte danke ordo unyo okay ok mal').has(ts.at(-1)!.t)) ts = ts.slice(0, -1);
  while (ts.length && ts.at(-1)!.raw === ',') ts.pop();
  const n = ts.length, w0 = ts[0]!.t, wl = ts.at(-1)!.t;

  /* 3. Nichts zu tun */
  if (n <= 3 && ts.every((t) => W('danke dankeschön vielen dank super toll gut prima perfekt klasse ok okay ja nein hallo hi hey moin servus tschüss ciao guten morgen tag abend gute nacht alles klar passt stimmt genau cool test ordo dir sehr schön mist na').has(t.t))) {
    return ja({ a: 'nichts', text: hat('danke', 'dank', 'dankeschön') ? 'Gern.' : hat('nein') ? 'Gut, ich lasse alles, wie es ist.' : hat('hallo', 'hi', 'hey', 'moin', 'servus', 'guten') ? 'Hallo. Womit fangen wir an?' : 'Alles klar.' });
  }
  if (n <= 5 && hat('rückgängig', 'zurücknehmen') || (n <= 3 && (vorne('nimm', 'zurück') || vorne('nimm', 'das', 'zurück') || vorne('undo')))) return ja({ a: 'rueckgaengig' });
  if (n <= 4 && hat('wiederherstellen') || vorne('redo')) return ja({ a: 'wiederholen' });
  if ((n === 1 && w0 === 'hilfe') || vorne('was', 'kannst') || vorne('wie', 'funktioniert') || vorne('hilf', 'mir') && n === 2) return ja({ a: 'hilfe' });
  if ((w0 === 'wie' && hat('lösche', 'lösch', 'lege', 'erstelle', 'mache', 'verschiebe', 'kann') && hat('ich', 'man')) || (W('soll sollte sollten').has(w0) && hat('ich', 'wir'))) return w0 === 'wie' ? ja({ a: 'hilfe' }) : ja({ a: 'nichts', text: 'Das entscheidest du. Sag mir einfach, was ich tun soll.' });
  if (willSenden(ts) && !muss && !erinnern) return ja({ a: 'nichts', text: 'Von selbst verschicke ich nichts. Öffne die Person in deinen Kontakten, dort kannst du ihr schreiben.' });
  if (W('schreib schreibe verfass verfasse formulier formuliere dichte').has(w0) && !frage && n > 2 && ts.slice(1, 7).some((t) => W('text gedicht aufsatz rede geschichte bewerbung einladung artikel').has(t.t)) && ts.slice(1, 4).some((t) => W('ein einen eine mir').has(t.t)) && hat('über', 'für', 'zum', 'zur') && !hat('liste', 'notiz', 'aufgabe')) return ja({ a: 'nichts', text: 'Eigene Texte schreibe ich nur mit einem Sprachmodell. Das lädst du in den Einstellungen unter „KI auf diesem Gerät“.' }, false);
  if (w0 === 'notiz' && n > 1 && !frage && !V.loeschenEnde.has(wl) && !V.schiebenEnde.has(wl) && !V.nennen.has(wl)) return ja({ a: 'anlegen', art: 'notiz', text: gross(wortlaut(src, V.anlegenEnde.has(wl) ? ts.slice(1, -1) : ts.slice(1))), z: Z([]) });
  const bedingt = ts.some((t, i) => WENN.has(t.t) && !(i > 0 && erinnern));

  /* 4. Fragen */
  const fr = (hoeflich || erinnern) && !V.suchen.has(ts[0]!.t) && !V.suchen.has(ts.at(-1)!.t) && !V.zeigen.has(ts[0]!.t) && !V.zeigen.has(ts.at(-1)!.t) && !hat('sagen') ? null : frageAus(); if (fr) return fr;

  const faellt = vorne('fällt') ? -1 : wl === 'aus' ? wo('fällt') : hat('entfällt') ? wo('entfällt') : wl === 'statt' && hat('nicht') ? wo('findet') : wl === 'abgesagt' ? wo('ist', 'wurde') : -1;
  if (faellt > 0 && !frage && !bedingt) return ja({ a: 'loeschen', ziel: { ...zielMitZeit(ts.slice(0, faellt)), art: 'termin' } });

  /* 5. Verneint: nichts tun */
  const verneint = ts.some((t) => NEIN.has(t.t)) && !erinnern && !(n > 4 && W('merk merke notier notiere halt halte schreib').has(w0) && ts.some((t) => t.t === 'dass' || t.raw === ','));   // „merk dir, dass Anna keine Nüsse mag“ ist Inhalt
  const nachK = ts.findIndex((t) => t.raw === ',');
  if (verneint && nachK > 0 && W('sag lösch storniere streich').has(ts[nachK + 1]?.t ?? '') && ts.slice(nachK + 2).every((t) => PRONOMEN.has(t.t) || t.t === 'ab' || FUELL.has(t.t))) return ja({ a: 'loeschen', ziel: { ...ziel(ts.slice(0, nachK).filter((t) => !NEIN.has(t.t) && !FINIT.has(t.t) && !W('wir ich').has(t.t))), art: 'termin' } });
  if (verneint) return hat('erledigt', 'fertig') && hat('doch') ? ja({ a: 'abhaken', offen: true, ziel: ziel(ts.filter((t) => !NEIN.has(t.t) && !FINIT.has(t.t) && !W('doch erledigt fertig').has(t.t))) }) : muss && !hat('kein', 'keine') ? aufgabeAus(ts) : ja({ a: 'nichts', text: 'Gut, ich ändere nichts.' }, nachK < 0);
  if (bedingt) { const r = befehl(); return r ? { ...r, sicher: false } : null; }

  /* 6. Befehle */
  const b = befehl(); if (b) return b;
  /* 7. Bloße Angabe */
  return angabe();

  /* ---------- Bausteine ---------- */
  function ziel(x: Tok[], z?: Zeit): Ziel {
    const l = listeIn(x); let r = x; const out: Ziel = { worte: [] };
    if (l && (l.prep || r.length > l.bis - l.von)) { const drin = r.length > l.bis - l.von && inhaltlich(r.slice(0, l.von)).some((t) => !ARTIKEL.has(t.t)); if (drin || l.prep) { out.liste = l.ref; r = [...r.slice(0, l.von), ...r.slice(l.bis)]; } }
    const art = r.map((t) => TYP.get(t.t)).find(Boolean); if (art) out.art = art; if (out.liste && !art) out.art = 'aufgabe';
    out.alle = r.some((t) => W('alle alles sämtliche allen').has(t.t));
    out.worte = r.filter((t) => (t.art === 'wort' || t.art === 'zahl' || t.art === 'uhr') && !ARTIKEL.has(t.t) && !TYPWORT.has(t.t) && !FUELL.has(t.t) && !PRONOMEN.has(t.t) && !W('mit beim bei von vom zum zur für am im in an auf über alle alles sämtliche allen komplett ganz ganze und namens heißt').has(t.t));
    if (z?.fund) out.z = z; return out;
  }
  /** Ziel mit eigener Zeitangabe: „den Termin morgen um 15 Uhr“ */
  function zielMitZeit(x: Tok[]): Ziel { const z = Z(x); return ziel(z.rest, z); }
  function aufgabeAus(x: Tok[]): Verstanden {
    const l = listeIn(x), r = l?.prep ? [...x.slice(0, l.von), ...x.slice(l.bis)] : x, z = Z(r), text = alsAufgabe(src, z.rest.filter((t) => !W('daran dran').has(t.t)));
    return ja({ a: 'anlegen', art: z.time || (erinnern && z.teil) ? 'termin' : 'aufgabe', text, z, erinnern: true, tun: true, ...(l?.prep ? { liste: l.ref } : {}) }, !!text);
  }
  function frageAus(): Verstanden | null {
    let q = ts; const zeig = V.zeigen.has(q[0]!.t), such = V.suchen.has(q[0]!.t) || (hoeflich && V.suchen.has(wl));
    if (such) { const r = ziel(q.filter((t) => !V.suchen.has(t.t) && !W('nach raus heraus').has(t.t))); return ja({ a: 'suche', worte: r.worte, art: r.art }); }
    if (vorne('weißt', 'du') || vorne('sag|sage|sagst', 'mir') || vorne('mir', 'sagen')) { q = q.slice(q[2]?.raw === ',' ? 3 : 2); if (!q.length) return null; }
    if (zeig && W('mir uns').has(q[1]?.t ?? '')) q = [q[0]!, ...q.slice(2)];
    const f0 = q[0]!.t, fw = FRAGEWORT.has(f0) || (W('um in auf mit ab bis für unter').has(f0) && FRAGEWORT.has(q[1]?.t ?? '')), fv = FRAGEVERB.has(f0) && (frage || q.length > 1 && W('ich wir es was du noch heute morgen der die das mein am im an').has(q[1]!.t) && !q.some((t) => PARTIZIP(t.t) && !W('eingetragen geplant notiert').has(t.t)));
    const kurzfrage = frage && !fw && !fv, H = (...x: string[]) => { const k = x.map(key); return q.some((t) => k.includes(t.t)); };
    const l = listeIn(q);
    if (zeig) {
      const z = Z(q.slice(1)), r = z.rest;
      if (r.length <= 3 && r.some((t) => t.t === 'kalender')) return ja({ a: 'zeigen', was: 'kalender', z });
      if (r.length <= 2 && r.some((t) => t.t === 'kontakte')) return ja({ a: 'zeigen', was: 'kontakte', z });
      if (r.length <= 2 && r.some((t) => t.t === 'einstellungen')) return ja({ a: 'zeigen', was: 'einstellungen', z });
      if (r.length <= 2 && r.some((t) => W('fläche flache arbeitsfläche').has(t.t))) return ja({ a: 'zeigen', was: 'flaeche', z });
    }
    if (!fw && !fv && !kurzfrage && !zeig) {
      /* Stichwort-Fragen ohne Fragezeichen: „Termine morgen“, „offene Aufgaben“, „Nummer von Mira“ */
      if (W('termine tagesplan agenda').has(f0)) { const z = Z(q.slice(1)); if (!z.time && !hat('eintragen', 'anlegen')) return ja({ a: 'agenda', z, was: f0 === 'termine' ? 'termine' : 'alles', worte: ziel(z.rest).worte }); }
      if (W('offene überfällige').has(f0) && q.length <= 4) return ja({ a: 'offen', ueberfaellig: f0 !== 'offene' });
      if (W('nummer telefonnummer handynummer mail email e-mail mailadresse adresse').has(f0) && W('von vom').has(q[1]?.t ?? '') && !telefonIn(src) && !q.some((t) => t.art === 'mail')) return ja({ a: 'wer', worte: ziel(q.slice(2)).worte, feld: feldVon(f0) });
      if (W('nächster nächstes').has(f0) && TYP.get(q[1]?.t ?? '') === 'termin' && q.length <= 5) { const z = Z(q.slice(2)); if (!z.fund) return ja({ a: 'wann', worte: ziel(z.rest).worte, naechster: true }); }
      return null;
    }
    const z = Z(q), r = z.rest;
    if (/^wie/.test(f0) && H('spät') || H('uhrzeit') && fw) return ja({ a: 'datum', z, uhr: true });
    if (fw && (H('datum') || (H('wochentag') || (H('tag') && W('welcher welchen was').has(f0))) && (H('ist', 'haben', 'fällt')) && !H('steht', 'los')) && r.length <= 5) return ja({ a: 'datum', z, uhr: false });
    if (f0 === 'wann' && H('hat') && H('zeit') && !H('ich', 'wir')) return ja({ a: 'nichts', text: 'Ich sehe nur deine eigenen Termine. Wann andere Zeit haben, weiß ich nicht.' });
    if (H('zeit', 'frei', 'lücke', 'luft', 'freie', 'freien', 'verfügbar') && (H('ich', 'wir', 'mein', 'noch', 'freie', 'freien') || zeig || fw || z.fund) && !H('freibad')) return ja({ a: 'frei', z });
    if (H('passt') && (z.fund || H('wann'))) return ja({ a: 'frei', z });
    if (f0 !== 'wann' && H('nummer', 'telefonnummer', 'handynummer', 'mail', 'email', 'e-mail', 'mailadresse', 'erreiche', 'telefon') && !H('rechnung', 'notiz')) { const fe = q.find((t) => W('nummer telefonnummer handynummer mail email e-mail mailadresse telefon').has(t.t)); return ja({ a: 'wer', worte: ziel(r.filter((t) => t !== fe && !FRAGEWORT.has(t.t) && !FRAGEVERB.has(t.t) && !V.zeigen.has(t.t) && !W('ich du erreiche lautet hat unter').has(t.t))).worte, feld: fe ? feldVon(fe.t) : 'phone' }); }
    if (H('sieht') && H('aus') && z.fund) return ja({ a: 'agenda', z, was: 'alles', worte: [] });
    if (H('firma', 'arbeitet') && fw) return ja({ a: 'wer', worte: fragWorte(r) });
    if (l && (fw || zeig || fv || kurzfrage) && (H('auf', 'was', 'zeig', 'zeige', 'fehlt') || kurzfrage) && !H('wie')) { const drauf = fv ? ziel([...q.slice(0, l.von), ...q.slice(l.bis)].filter((t) => !FRAGEVERB.has(t.t) && !W('schon').has(t.t))).worte : []; return drauf.length && fv ? ja({ a: 'suche', worte: drauf, art: 'aufgabe' }) : ja({ a: 'inhalt', liste: l.ref }); }
    if (H('überfällig', 'überfällige', 'überfälligen')) return ja({ a: 'offen', ueberfaellig: true });
    if (H('offen', 'offene', 'offenen', 'unerledigt') || (H('nicht') && H('erledigt')) || (H('aufgaben', 'todos') && !z.fund)) return ja({ a: 'offen', ...(l ? { liste: l.ref } : {}) });
    if ((H('nächstes', 'nächster', 'nächste', 'nächsten') && (H('kommt', 'termin', 'dran', 'steht')) && !z.fund)) return ja({ a: 'wann', worte: fragWorte(r), naechster: true });
    const worte = fragWorte(r);
    if (f0 === 'wer' && !z.fund) return ja({ a: 'wer', worte }, worte.length > 0 && worte.length < 3);
    if (H('wann') || (W('um').has(f0) && H('wieviel', 'wie'))) return worte.length ? ja({ a: 'wann', worte }, !H('zuletzt', 'letztes', 'letzte', 'letzten')) : null;
    if (H('termin', 'termine', 'los', 'steht', 'ansteht', 'geplant', 'vor', 'liegt', 'plan', 'anliegt', 'programm') || (z.fund && (H('was', 'zeig', 'zeige', 'mache', 'muss', 'machen', 'tun', 'heute') || kurzfrage || fv))) {
      if (!l && !(H('steht') && H('notiz')) && (z.fund || H('termin', 'termine', 'an', 'los', 'vor', 'plan', 'eingetragen') )) return ja({ a: 'agenda', z, was: H('termin', 'termine', 'meetings') ? 'termine' : H('aufgaben', 'aufgabe', 'todos', 'erledigen') ? 'aufgaben' : 'alles', worte, zahl: H('viele', 'wieviele') }, !z.repeat);
    }
    if (fv && V.schieben.has(f0)) return null;
    const art = r.map((t) => TYP.get(t.t)).find(Boolean);
    if (worte.length && (zeig || fw || fv || (kurzfrage && worte.length <= 4))) return { absicht: { a: 'suche', worte, art, offenGefragt: !zeig }, sicher: zeig };
    return null;
  }
  function fragWorte(r: Tok[]): Tok[] {
    return ziel(r).worte.filter((t) => !FRAGEWORT.has(t.t) && !FRAGEVERB.has(t.t) && !FINIT.has(t.t) && !V.zeigen.has(t.t) && !W('ich du wir uns mich an los vor so viele es überhaupt schon irgendwas alles etwas geplant ansteht steht anliegt plan programm machen mache tun treffe treffen sehe nächster nächstes nächste nächsten als dran war über weiß weißt sagen mal da drin genau eigentlich erledigen notiert geschrieben aufgeschrieben dazu eingetragen kommt anstehen findet statt beginnt fängt arbeitet firma bis unter fertig sein wieder').has(t.t));
  }
  function befehl(): Verstanden | null {
    const erst = ts.findIndex((t) => !FUELL.has(t.t)), e0 = ts[erst]?.t ?? w0, ohneFuell = (x: Tok[]) => x.filter((t) => !FUELL.has(t.t)), rufWort = W('anrufen anklingeln durchklingeln telefonieren');
    const nachAuf = () => {                                                       // letzte Zeitangabe hinter „auf / zu / nach“ ist das neue Ziel
      for (let i = ts.length - 1; i > 0; i--) if (W('auf nach').has(ts[i]!.t) && !W('hinten vorne vorn').has(ts[i + 1]?.t ?? '')) { const z = Z(ts.slice(i)); const r = z.rest.filter((t) => !W('auf nach den die das um').has(t.t) && !FUELL.has(t.t) && !V.schiebenEnde.has(t.t) && !V.aendern.has(t.t) && t.art !== 'zeichen'); if (z.fund && !r.length) return { i, z }; }
      return null;
    };

    /* Anruf */
    const rufI = ts.findIndex((t) => V.rufen.has(t.t));
    if (rufI === erst && (wl === 'an' || ts.some((t) => t.t === 'an') || n <= 3 || wl === 'zurück' || hat('durch'))) {
      const z = Z(ts), r = z.rest.filter((t) => !V.rufen.has(t.t) && !W('an zurück durch').has(t.t));
      if (z.fund) return ja({ a: 'anlegen', art: z.time ? 'termin' : 'aufgabe', text: gross(wortlaut(src, ohneFuell(ohneArtikel(r)))) + ' anrufen', z, erinnern: true });
      return ja({ a: 'anruf', worte: ziel(r).worte });
    }
    if (vorne('verbinde|verbinden|verbind', 'mich', 'mit')) return ja({ a: 'anruf', worte: ziel(ts.slice(3)).worte });
    if (rufWort.has(wl) && !muss && !erinnern && !brauche) { const z = Z(ts); if (!z.fund && !listeIn(ts) && !ts.some((t) => TYPWORT.has(t.t))) return ja({ a: 'anruf', worte: ziel(ts.slice(0, -1)).worte, fragen: !hoeflich && wl === 'anrufen' }); }

    /* Kontakt: Nummer oder Mail im Satz, oder „neuer Kontakt“ */
    const neuKontakt = ts.slice(0, 5).some((t) => t.t === 'kontakt') && !V.loeschen.has(e0) && !V.loeschenEnde.has(wl) && !V.aendern.has(e0);
    if (neuKontakt && n > 1) return kontakt(ts, true);
    if ((telefonIn(src) || ts.some((t) => t.art === 'mail')) && !muss && !erinnern && !listeIn(ts) && !hat('notiz') && !V.loeschen.has(e0)) return kontakt(ts, false);

    /* Löschen, absagen */
    const absagen = (W('sag sage').has(e0) && hat('ab')) || (V.loeschenEnde.has(wl) && wl !== 'streichen'), vonListe = listeIn(ts)?.prep === 'von';
    const weg = W('mach mache tu nimm wirf schmeiß hau').has(e0) && (W('weg raus').has(wl) || (e0 === 'nimm' && vonListe)) || (hat('kann', 'können') && wl === 'weg');
    if (V.loeschen.has(e0) || (absagen && !muss && !erinnern) || weg || (W('streich streiche').has(e0) && ts.some((t) => TYP.get(t.t) === 'termin' || t.t === 'kalender'))) {
      const was = absagen && hat('alles') ? wo('was') : -1, x = ts.filter((t, i) => !(was >= 0 && i >= was && W('was noch ansteht ist steht an so').has(t.t)) && !W('kalender aus').has(t.t) && !(absagen && t.t === 'ab') && !V.loeschen.has(t.t) && !V.loeschenEnde.has(t.t) && !W('sag sage weg raus kann können').has(t.t) && !(V.anlegen.has(t.t) && t === ts[erst]) && !(t === ts.at(-1) && t.t === 'ab') && !(t.t === 'streich' || t.t === 'streiche'));
      const zi = zielMitZeit(x); if (absagen && !zi.art && wl !== key('löschen') && wl !== 'entfernen') zi.art = 'termin'; return ja({ a: 'loeschen', ziel: zi });
    }

    /* Umbenennen: „nenn die Liste Einkauf in Wochenmarkt um“, „X heißt jetzt Y“ */
    const heisst = wo('heißt');
    if (V.nennen.has(e0) || wl === 'umbenennen' || (V.aendern.has(e0) && !nachAuf() && hat('in', 'zu'))) {
      let i = -1; ts.forEach((t, k) => { if (W('in zu').has(t.t) && k > erst) i = k; });
      const ende = W('um umbenennen ab').has(wl) ? -1 : undefined;
      if (i > 0 && i < n - 1) return ja({ a: 'umbenennen', ziel: ziel(ts.slice(0, i).filter((t, k) => k !== erst || !(V.nennen.has(t.t) || V.aendern.has(t.t)))), neu: gross(wortlaut(src, ts.slice(i + 1, ende))) });
      return null;
    }
    if (W('heißen').has(wl) && hat('soll')) { const i = wo('soll'), da = listeIn(ts.slice(0, i)); return ja({ a: 'umbenennen', ziel: da ? { worte: [], art: 'liste', liste: da.ref.name ? da.ref : { name: wortlaut(src, ts.slice(da.bis, i)) || null } } : ziel(ts.slice(0, i)), neu: gross(wortlaut(src, ohneFuell(ts.slice(i + 1, -1)))) }); }
    if (heisst > 0 && ts[heisst + 1] && W('jetzt nun ab').has(ts[heisst + 1]!.t)) return ja({ a: 'umbenennen', ziel: ziel(ts.slice(0, heisst)), neu: gross(wortlaut(src, ts.slice(heisst + 2))) });

    /* Verlängern, kürzen, „dauert jetzt zwei Stunden“ */
    if (V.laenger.has(e0) || V.kuerzer.has(e0) || V.laenger.has(wl) || V.kuerzer.has(wl)) {
      const s = V.laenger.has(e0) || V.laenger.has(wl) ? 1 as const : -1 as const, z = Z(ts), mi = z.schub?.minuten ?? z.mins;
      if (mi) return ja({ a: 'dauer', ziel: ziel(z.rest.filter((t) => !V.laenger.has(t.t) && !V.kuerzer.has(t.t))), mins: mi, ...(hat('auf') ? {} : { rel: s }) });
    }
    if (hat('dauert') && !frage) { const z = Z(ts); if (z.mins) return ja({ a: 'dauer', ziel: ziel(z.rest.filter((t) => t.t !== 'daurt' && t.t !== key('dauert') && !W('nur jetzt').has(t.t))), mins: z.mins }); }

    /* Verschieben: neues Ziel hinter „auf“, sonst eine Verschiebung („eine Stunde später“) */
    const schieb = V.schieben.has(e0) || (V.schiebenEnde.has(wl) && !muss && !erinnern), setzAuf = W('setz setze leg lege mach mache änder ändere ändern').has(e0) || V.aendern.has(wl);
    const na = nachAuf();
    if (schieb || (setzAuf && na && !hat('erledigt'))) {
      const raus = (t: Tok) => !V.schieben.has(t.t) && !V.schiebenEnde.has(t.t) && !V.aendern.has(t.t) && !(t === ts[erst] && setzAuf);
      if (na) { const zi = zielMitZeit(ts.slice(0, na.i).filter(raus)); return ja({ a: 'verschieben', ziel: zi, nach: na.z }); }
      if (schieb) { const z = Z(ts.filter(raus)); if (z.fund) return ja({ a: 'verschieben', ziel: ziel(z.rest), nach: z }); return ja({ a: 'verschieben', ziel: ziel(z.rest), nach: z }); }
    }
    if (setzAuf && !listeIn(ts)) { const z = Z(ts.slice(erst + 1)); if (z.schub?.zeichen && !z.day) return ja({ a: 'verschieben', ziel: ziel(z.rest), nach: z }); if (z.mins && !z.day && !z.time && (hat('lang', 'länger', 'kürzer') || TYP.get(z.rest.at(-1)?.t ?? '') === 'termin')) return ja({ a: 'dauer', ziel: ziel(z.rest.filter((t) => !W('lang länger kürzer').has(t.t))), mins: z.mins, ...(hat('länger') ? { rel: 1 as const } : hat('kürzer') ? { rel: -1 as const } : {}) }); }
    const liebI = ts.findIndex((t, i) => t.t === 'lieber' || (t.t === 'ab' && ts[i + 1]?.t === 'jetzt'));        // „doch lieber am Freitag“ · „ab jetzt immer um 8“
    if (liebI >= 0 && !muss && !erinnern) { const z = Z(ts.slice(liebI + 1)); if ((z.day || z.time) && inhaltlich(z.rest).every((t) => FUELL.has(t.t) || W('immer').has(t.t))) return ja({ a: 'verschieben', ziel: ziel(ts.slice(0, liebI)), nach: z }); }
    const begI = ts.findIndex((t) => W('fängt beginnt startet geht').has(t.t));     // „Der Elternabend fängt erst um halb acht an“
    if (begI > 0 && !frage && !hat('ich', 'wir')) { const z = Z(ts.slice(begI + 1)); if (z.time && inhaltlich(z.rest).every((t) => FUELL.has(t.t) || W('erst schon an los').has(t.t))) return ja({ a: 'verschieben', ziel: ziel(ts.slice(0, begI)), nach: z }); }
    const istI = ts.findIndex((t) => W('ist findet').has(t.t));                    // „Der Zahnarzt ist jetzt erst am Freitag“
    if (istI > 0 && ts.slice(istI).some((t) => W('jetzt doch erst schon statt').has(t.t)) && !hat('erledigt', 'fertig')) { const z = Z(ts.slice(istI + 1)); if ((z.day || z.time) && inhaltlich(z.rest).every((t) => FUELL.has(t.t) || W('erst schon statt').has(t.t))) return ja({ a: 'verschieben', ziel: ziel(ts.slice(0, istI)), nach: z }); }

    /* Abhaken: „hak Milch ab“, „Milch ist erledigt“, „hab Milch gekauft“ */
    const kom = ts.findIndex((t) => t.raw === ','); if (kom > 0 && wl === 'abhaken') { const i = ts.slice(0, kom).findIndex((t) => W('ist sind').has(t.t)); return ja({ a: 'abhaken', offen: false, vorsichtig: true, ziel: ziel(ts.slice(0, i > 0 ? i : kom)) }); }
    if (n <= 4 && vorneAb(-2, 'hab|habe|haben', 'ich|wir')) return ja({ a: 'abhaken', offen: false, vorsichtig: true, ziel: ziel(ts.slice(0, -2)) });
    const erl = wo('erledigt', 'fertig', 'geschafft', 'abgehakt');
    if (W('mach mache setz setze').has(e0) && ts.some((t) => t.t === 'haken')) return ja({ a: 'abhaken', offen: false, ziel: ziel(ts.filter((t, i) => i !== erst && !W('haken an hinter dran').has(t.t))) });
    const fertigMachen = erl >= 0 && INFINITIV(ts[erl + 1]);                         // „Präsentation fertig machen bis morgen“ ist ein Auftrag, kein Abhaken
    if (V.haken.has(e0) || (V.hakenEnde.has(wl) && !muss) || (erl >= 0 && !brauche && !muss && !INFINITIV(ts.at(-1)) && !fertigMachen)) {
      const wieder = hat('wieder') && hat('offen', 'auf'), x = ts.filter((t) => !V.haken.has(t.t) && !V.hakenEnde.has(t.t) && !W('erledigt fertig geschafft abgehakt ist sind hab habe haben ich wir als auf markier markiere markieren setz setze mach mache ab schon wurde heute gestern gerade sein').has(t.t) || t.t.endsWith('liste'));
      const mitPrep = ts.filter((t, i) => x.includes(t) || (W('auf von').has(t.t) && (ts[i + 1]?.t.endsWith('liste') || ts[i + 2]?.t.endsWith('liste'))));
      return ja({ a: 'abhaken', ziel: ziel(mitPrep), offen: wieder }, true);
    }
    if (!frage && PARTIZIP(wl) && (W('hab habe haben').has(w0) || vorne('ich|wir', 'hab|habe|haben') || hat('ist', 'sind') || hat('hab', 'habe', 'haben') && hat('ich', 'wir'))) return ja({ a: 'abhaken', vorsichtig: true, offen: false, ziel: ziel(ts.slice(0, -1).filter((t) => !W('ich wir hab habe haben ist sind schon gerade heute gestern endlich').has(t.t))) }, false);

    /* Etwas an eine vorhandene Notiz hängen */
    if (W('schreib schreibe ergänz ergänze füg füge häng hänge').has(e0) || wl === key('ergänzen')) {
      const zi = ts.findIndex((t, i) => TYP.get(t.t) === 'notiz' && i > 0 && ts.slice(Math.max(0, i - 3), i).some((x) => W('in zur zu an der').has(x.t)));
      if (zi > 0 && ts.slice(0, zi).some((x) => W('in zur zu an').has(x.t))) {
        let p = zi; while (p > 0 && !W('in zur zu an').has(ts[p]!.t)) p--;
        const davor = ts.slice(erst + 1, p), k = zi + 1, danach = ts.slice(k).filter((t) => !(t === ts.at(-1) && V.partikel.has(t.t)));
        if (inhaltlich(davor).length) return ja({ a: 'ergaenzen', ziel: { worte: ziel(danach).worte, art: 'notiz' }, text: gross(wortlaut(src, davor)) });
      }
    }

    /* Anlegen */
    if (erinnern) { let x = ts; const d = x.findIndex((t) => W('daran dran').has(t.t)); if (d >= 0) x = [...x.slice(0, d), ...x.slice(d + 1)]; const an = x.findIndex((t) => W('an ans').has(t.t) && !zeitlichNach(x, t)); if (an >= 0) x = [...x.slice(0, an), ...x.slice(an + 1)]; return aufgabeAus(x.filter((t, i) => !(t.raw === ',' && i < 6))); }
    const verbVorn = V.anlegen.has(e0) || V.anlegenEnde.has(e0), verbHinten = V.anlegenEnde.has(wl), l = listeIn(ts);
    const listenverb = hoeflich && W('schreiben setzen packen tun nehmen').has(wl);
    if (l?.prep && ['auf', 'zu', 'zur', 'in', 'an'].includes(l.prep) && (verbVorn || verbHinten || listenverb || brauche || muss || (!ts.some((t) => FINIT.has(t.t) && !W('muss müssen soll sollen sollte kommt fehlt fehlen').has(t.t))))) {
      let x = [...ts.slice(0, l.von), ...ts.slice(l.bis)]; if (verbVorn) x = x.filter((t) => t !== ts[erst]); if (verbHinten || listenverb) x = x.filter((t) => t !== ts.at(-1));
      if (x.length > 1 && V.partikel.has(x.at(-1)!.t)) x = x.slice(0, -1);
      if (!verbVorn && !muss && !brauche) x = x.filter((t) => !W('muss müssen soll sollen sollte kommt fehlt fehlen').has(t.t)); if (x.length > 1 && x.at(-1)!.t === 'mit') x = x.slice(0, -1);
      while (x.length && (x[0]!.art === 'zeichen' || x[0]!.t === 'dass')) x = x.slice(1);
      const z = Z(ohneFuell(x)), p = punkteAus(src, z.rest); if (p.length) return ja({ a: 'punkte', liste: l.ref, punkte: p, z });
    }
    if (verbVorn || verbHinten || listenverb) {
      let x = ts.filter((t, i) => i >= erst && !(verbVorn && i === erst) && !((verbHinten || listenverb) && i === n - 1));
      const zi1 = x.findIndex((t) => /["„“”»«]/.test(t.raw)), zi2 = x.findIndex((t, i) => i > zi1 && /["“”»«]/.test(t.raw));            // „…“ ist wörtlich der Inhalt
      const wohin = x.findIndex((t, i) => TYPWORT.has(t.t) && W('aufgaben todos notizen').has(t.t) && ts.length > 2 && W('bei zu in unter').has(x[x[i - 1] && ARTIKEL.has(x[i - 1]!.t) ? i - 2 : i - 1]?.t ?? ''));
      if (wohin >= 0) { const ar = TYP.get(x[wohin]!.t)! as 'aufgabe' | 'notiz', ab0 = ARTIKEL.has(x[wohin - 1]!.t) ? wohin - 2 : wohin - 1, z = Z([...x.slice(0, ab0), ...x.slice(wohin + 1)].filter((t) => !V.partikel.has(t.t))); const text = zi1 >= 0 && zi2 > zi1 ? src.slice(x[zi1]!.b, x[zi2]!.a).trim() : alsAufgabe(src, z.rest); if (text) return ja({ a: 'anlegen', art: ar, text: gross(text), z }); }
      const ka = x.findIndex((t) => t.t === 'kalender'); if (ka > 0) { let v = ka - 1; if (ARTIKEL.has(x[v]!.t)) v--; if (v >= 0 && W('in im').has(x[v]!.t)) x = [...x.slice(0, v), ...x.slice(ka + 1)]; }
      if (verbVorn && W('merk merke notier notiere schreib schreibe halt halte').has(e0) && ka < 0 && !(x.at(-1)?.t === 'rein' && Z(x).fund)) {
        const an = x.findIndex((t) => t.raw === ',' || t.t === 'dass'); x = x.filter((t, i) => !(i < 5 && x.slice(0, i).every((y) => FUELL.has(y.t) || W('dir auf fest dass').has(y.t) || y.raw === ',') && (FUELL.has(t.t) || W('dir auf fest dass').has(t.t))) && !(i <= an && t.raw === ','));
        if (x.length > 1 && x.at(-1)!.t === 'auf') x = x.slice(0, -1);
        const art = TYP.get(ohneArtikel(ohneFuell(x))[0]?.t ?? '');
        if (!inhaltlich(x).length || (W('schreib schreibe').has(e0) && inhaltlich(x).length === 1)) return null;
        if (art !== 'termin' && art !== 'aufgabe') return ja({ a: 'anlegen', art: 'notiz', text: gross(wortlaut(src, art === 'notiz' ? ohneArtikel(x).slice(1) : x)), z: Z([]) });
      }
      if (x.length > 1 && V.partikel.has(x.at(-1)!.t)) x = x.slice(0, -1);
      while (x.length > 1 && (W('neue neuer neues neuen').has(x[0]!.t) || ARTIKEL.has(x[0]!.t) || FUELL.has(x[0]!.t))) x = x.slice(1);
      const art = TYP.get(x[0]?.t ?? ''), nur = x.length === 1 && TYPWORT.has(x[0]!.t);
      if (l && !l.prep && (art === 'liste' || x[0]?.t.endsWith('liste') || x.some((t) => t.t === 'liste'))) {
        const li = x.findIndex((t) => t.t.endsWith('liste')), dann = x.slice(li + 1), mit = dann.findIndex((t) => t.t === 'mit'), kopf = mit >= 0 ? dann.slice(0, mit) : dann;
        const name = x[li]!.t === 'liste' ? wortlaut(src, kopf.filter((t, i) => !(i < 2 && W('namens für die den das mit').has(t.t) || t.t === 'namens'))) : x[li]!.raw;
        return ja({ a: 'liste', name: gross(name), punkte: mit >= 0 ? punkteAus(src, dann.slice(mit + 1)) : [] });
      }
      if (art === 'notiz') return ja({ a: 'anlegen', art, text: gross(wortlaut(src, x.slice(1).filter((t, i) => !(i === 0 && (t.t === 'dass' || t.raw === ',' || t.t === 'mit'))))), z: Z([]) });
      const z = Z(x); if (verbVorn && z.rest.length > 1 && V.partikel.has(z.rest.at(-1)!.t)) z.rest = z.rest.slice(0, -1);
      if (art === 'aufgabe') return ja({ a: 'anlegen', art, text: nur ? '' : alsAufgabe(src, z.rest.slice(1)), z });
      if (art !== 'termin' && !z.time && W('mach mache nimm tu').has(e0) && !INFINITIV(z.rest.at(-1))) return null;
      if (art === 'termin' || z.day || z.time) { const tun = art !== 'termin' && !z.time && INFINITIV(z.rest.at(-1)); return ja({ a: 'anlegen', art: tun ? 'aufgabe' : 'termin', text: nur ? '' : tun ? alsAufgabe(src, z.rest) : terminTitel(src, z.rest), z, tun }); }
      if (W('mach mache nimm tu setz setze leg lege plan plane pack packe').has(e0)) return null;
      return z.rest.length ? ja({ a: 'anlegen', art: null, text: gross(wortlaut(src, z.rest)), z }) : null;
    }
    if (muss || brauche) {
      if (brauche && !INFINITIV(ts.at(-1))) { if (TYP.get(ohneArtikel(ts)[0]?.t ?? '') === 'termin') { const z = Z(ts); return ja({ a: 'anlegen', art: 'termin', text: terminTitel(src, z.rest), z }); } if (hat('hilfe', 'pause', 'urlaub', 'ruhe')) return null; const z = Z(ts); return ja({ a: 'punkte', liste: { name: 'Einkauf' }, punkte: punkteAus(src, ohneFuell(z.rest)), z }, false); }
      const z = Z(ts), zum = z.rest.findIndex((t) => W('zum zur').has(t.t)); if (z.time && zum >= 0 && !INFINITIV(ts.at(-1))) return ja({ a: 'anlegen', art: 'termin', text: terminTitel(src, z.rest.slice(zum)), z });
      return INFINITIV(ts.at(-1)) || W('zum zur').has(z.rest[0]?.t ?? '') ? aufgabeAus(ts) : null;
    }
    return null;
  }
  function vorneAb(i: number, ...x: string[]) { return x.every((y, k) => { const t = ts.at(i + k); return !!t && y.split('|').map(key).includes(t.t); }); }
  function zeitlichNach(x: Tok[], t: Tok): boolean { const i = x.indexOf(t), z = Z(x.slice(i, i + 4)); return z.fund && !z.rest.includes(t); }

  /** Ohne Tätigkeitswort: „Zahnarzt morgen 15 Uhr“, „ich habe um drei Zahnarzt“, „morgen Müll rausbringen“ */
  function angabe(): Verstanden | null {
    let x = ts; if (ts.some((t) => V.loeschen.has(t.t) || V.loeschenEnde.has(t.t) || V.schieben.has(t.t))) return null;
    if (V.anlegen.has(w0) && !W('neu neue neuer neues neuen').has(w0)) return null;
    if (vorne('ich|wir', 'habe|hab|haben|bin|sind|treffe|treffen|gehe|gehen|fahre|fahren|fliege')) { habe = true; const treffe = W('treffe treffen').has(ts[1]!.t); x = ts.slice(2); const z = Z(x); if (!z.time || PARTIZIP(wl) || (z.day && z.day < tagHeute())) return null; const text = terminTitel(src, z.rest); return text ? ja({ a: 'anlegen', art: 'termin', text: treffe ? text + ' treffen' : text, z }, false) : null; }
    if (n > 2 && W('habe hab haben').has(ts.find((t) => FINIT.has(t.t))?.t ?? '') && hat('ich', 'wir')) { x = ts.filter((t) => !W('ich wir habe hab haben').has(t.t)); const z = Z(x); if (z.time && !PARTIZIP(wl)) { const text = terminTitel(src, z.rest); if (text) return ja({ a: 'anlegen', art: 'termin', text, z }, false); } return null; }
    { const z = Z(ts); if (z.schub?.zeichen && z.rest.length <= 5 && !z.time) return ja({ a: 'verschieben', ziel: ziel(z.rest), nach: z }); }
    if (ts.some((t) => t.t === 'geburtstag') && hat('hat') && !hat('hatte')) ts = x = ts.filter((t) => t.t !== 'hat');
    if (ts.some((t) => W('hoffentlich vielleicht leider eigentlich eventuell wahrscheinlich bestimmt anscheinend angeblich').has(t.t))) return null;
    if (ts.some((t) => W('ich wir er sie es du ihr man').has(t.t))) return null;
    const z = Z(x);
    if (ts.some((t) => FINIT.has(t.t) && t.t !== 'kommt' && !(t === z.rest.at(-1) && z.rest.length > 1 && t.t === 'gehen'))) return null; if (z.day && z.day < tagHeute()) return null;
    if (z.rest.length > 1 && z.rest[0]!.t === 'kommt') z.rest = z.rest.slice(1);
    if (z.rest.length > 1 && z.rest.at(-1)!.t === 'kommt') z.rest = z.rest.slice(0, -1);
    /* Ein kleingeschriebenes Wort auf -t mitten im Satz ist fast immer ein Tätigkeitswort: Das ist eine Erzählung, kein Auftrag. */
    if (z.rest.slice(1).some((t) => /^\p{Lu}/u.test(t.raw)) || /^\p{Lu}/u.test(src.trim())) if (z.rest.some((t, i) => i > 0 && t.art === 'wort' && /^\p{Ll}{3,}t$/u.test(t.raw) && !W('mit statt samt seit ernst').has(t.t))) return null;
    const rest = z.rest.filter((t) => t.art !== 'zeichen' || /[^,;.!]/.test(t.raw)); const l = listeIn(ts);
    if (l && !l.prep && l.von === 0 && l.bis < n) return ja({ a: 'punkte', liste: l.ref, punkte: punkteAus(src, ts.slice(l.bis)), z: Z([]) }, true);
    if (l && n <= 3) return ja({ a: 'inhalt', liste: l.ref });
    if (!rest.length) return z.day || z.time ? (z.time || z.repeat ? null : ja({ a: 'agenda', z, was: 'alles', worte: [] })) : null;
    if (z.time || z.repeat) return ja({ a: 'anlegen', art: 'termin', text: INFINITIV(rest.at(-1)) ? alsAufgabe(src, rest) : terminTitel(src, rest), z, tun: INFINITIV(rest.at(-1)) }, rest.length <= 8);
    const art = TYP.get(ohneArtikel(rest)[0]!.t);
    if (art === 'notiz') return rest.length > 1 ? ja({ a: 'anlegen', art, text: gross(wortlaut(src, ts.slice(ts.indexOf(rest[0]!) + 1))), z: Z([]) }) : null;
    if (art === 'aufgabe' && rest.length > 1) return ja({ a: 'anlegen', art, text: alsAufgabe(src, rest.slice(1)), z });
    if (art === 'termin' && (rest.length > 1 || z.fund)) return ja({ a: 'anlegen', art, text: rest.length > 1 ? terminTitel(src, rest) : '', z });
    if (INFINITIV(rest.at(-1)) && rest.length > 1) return ja({ a: 'anlegen', art: 'aufgabe', text: alsAufgabe(src, rest), z, tun: true }, rest.length <= 6);
    /* Nur eine Frist („Steuer bis Freitag“, „Bericht bis 20.3.“): eine Aufgabe, fällig am letzten Tag */
    if (z.bis && !z.day && !z.time && !z.repeat) return ja({ a: 'anlegen', art: 'aufgabe', text: alsAufgabe(src, rest), z, tun: true }, rest.length <= 5);
    if (z.day || z.teil) return ja({ a: 'anlegen', art: 'termin', text: terminTitel(src, rest), z }, rest.length <= 5);
    return rest.length <= 4 ? ja({ a: 'suche', worte: ziel(rest).worte, offenGefragt: true }, rest.length <= 2) : null;
  }
  function tagHeute() { const p = (x: number) => String(x).padStart(2, '0'); return `${jetzt.getFullYear()}-${p(jetzt.getMonth() + 1)}-${p(jetzt.getDate())}`; }

  function kontakt(x: Tok[], neu: boolean): Verstanden | null {
    const phone = telefonIn(src), mail = x.find((t) => t.art === 'mail')?.raw, von = phone ? src.indexOf(phone) : -1;
    let r = x.filter((t) => t.art !== 'mail' && !(phone && t.a >= von && t.b <= von + phone.length));
    r = r.filter((t, i) => !(i < 6 && (V.anlegen.has(t.t) || ARTIKEL.has(t.t) || FUELL.has(t.t) || W('kontakt namens an').has(t.t))) && !V.anlegenEnde.has(t.t) && !W('nummer telefonnummer handynummer telefon handy tel mobil mail email e-mail mailadresse ist hat lautet unter jetzt die neue neu eine als').has(t.t) && !/^[:.()]$/.test(t.raw));
    if (r.length && V.partikel.has(r.at(-1)!.t)) r = r.slice(0, -1);
    const teile: Tok[][] = [[]]; const met: Tok[] = [];
    const k = r.findIndex((t) => W('kennengelernt getroffen').has(t.t)); if (k >= 0) { const vor = r.slice(0, k), mi = vor.map((t) => W('auf bei in beim').has(t.t)).lastIndexOf(true); if (mi > 0) { met.push(...vor.slice(mi + 1)); r = vor.slice(0, mi); } else { met.push(...r.slice(k + 1)); r = vor; } }
    for (const t of r) if (t.raw === ',' || t.raw === ';' || t.t === 'und') teile.push([]); else teile.at(-1)!.push(t);
    let firm: string | undefined; const namen: Tok[] = [];
    for (const [i, t0] of teile.filter((y) => y.length).entries()) { let t = t0; const f = t.findIndex((y, j) => W('firma von bei').has(y.t) && (i > 0 || j > 0)); if (f >= 0 && t.slice(f).some((y) => !W('firma von bei der').has(y.t))) { firm = wortlaut(src, t.slice(f).filter((y) => !W('firma von bei der').has(y.t))); t = t.slice(0, f); } if (t.length) { if (!namen.length) namen.push(...t.filter((y) => !W('von').has(y.t))); else firm ??= wortlaut(src, t); } }
    const name = wortlaut(src, namen); if (!name || namen.length > 4) return null;
    return ja({ a: 'kontakt', name: name.split(' ').map(gross).join(' '), neu, ...(phone ? { phone } : {}), ...(mail ? { email: mail } : {}), ...(firm ? { firm: gross(firm) } : {}), ...(met.length ? { met: gross(wortlaut(src, ohneArtikel(met))) } : {}) });
  }
}
const feldVon = (t: string): 'phone' | 'email' => (t.includes('mail') ? 'email' : 'phone');
export function telefonIn(s: string): string | null { for (const m of s.matchAll(TELEFON)) if (m[0].replace(/\D/g, '').length >= 7 && !/^\d{4}-\d{2}-\d{2}$/.test(m[0]) && !/^\d{1,2}\s?-\s?\d{1,2}$/.test(m[0])) return m[0].trim(); return null; }

/** Mehrere Befehle in einem Satz trennen: nur vor einem klaren Befehlswort, nie innerhalb eines Inhalts mit Doppelpunkt */
const START = W('lösch lösche leg lege trag trage verschieb verschiebe hak hake ruf rufe notier notiere erstell erstelle erinner erinnere schreib schreibe setz setze pack packe streich streiche benenn benenne füg füge speicher speichere verlänger verlängere merk merke sag zeig');
export function teile(src: string): string[] {
  const ts = tokens(src), out: string[] = []; let von = 0;
  if (ts.some((t) => t.raw === ':')) return [src.trim()];
  for (let i = 1; i < ts.length - 1; i++) {
    let j = i; const t = ts[i]!;
    if (!(t.t === 'und' || t.t === 'dann' || /^[,;.!]$/.test(t.raw))) continue;
    while (ts[j + 1] && W('und dann danach bitte noch auch außerdem').has(ts[j + 1]!.t)) j++;
    const f = ts[j + 1]; if (!f || !START.has(f.t)) continue;
    if (!START.has(ts[von === 0 ? 0 : ts.findIndex((x) => x.a >= von)]!.t) && !/[.!;]/.test(t.raw) && !ts.slice(0, i).some((x) => START.has(x.t) || V.anlegenEnde.has(x.t) || V.loeschenEnde.has(x.t) || x.t.endsWith('liste')) && !zeitig(ts.slice(0, i))) continue;
    out.push(src.slice(von, t.a).trim()); von = f.a; i = j;
  }
  out.push(src.slice(von).trim());
  if (out.length === 1) {                                                          // „morgen um 15 Uhr Zahnarzt und um 17 Uhr Friseur“: zwei Termine
    const hat = (x: Tok[]) => { const z = zeit(x, new Date(2026, 0, 1, 0, 0)); return !!z.time && z.rest.some((t) => t.art === 'wort' && !V.anlegen.has(t.t) && !V.partikel.has(t.t) && !FUELL.has(t.t)); };
    if (!FRAGEWORT.has(ts[0]?.t ?? '') && !ts.some((t) => V.schieben.has(t.t) || V.schiebenEnde.has(t.t) || t.t === 'dass')) for (let i = 1; i < ts.length - 1; i++) if ((ts[i]!.t === 'und' || ts[i]!.raw === ',') && hat(ts.slice(0, i)) && hat(ts.slice(i + 1))) {
      let k = i + 1; while (W('und danach dann').has(ts[k]!.t)) k++; const l = ts.at(-1)!, ende = V.anlegen.has(ts[0]!.t) && V.partikel.has(l.t) ? l.a : src.length;
      return [src.slice(0, ts[i]!.a).trim(), ...teile(src.slice(ts[k]!.a, ende).trim())];
    }
  }
  return out.filter(Boolean);
}
const zeitig = (ts: Tok[]) => ts.some((t) => t.t === 'uhr' || t.art === 'uhr');
