/* Werkzeuge des Modells: wenige, klare. Jeder Aufruf wird hier geprüft; ausgeführt wird über dieselben Wege wie bei den Regeln.
   Schutz vor eingeschleusten Anweisungen ist gebaut, nicht erbeten:
   – Was überhaupt erlaubt ist (anlegen, ändern, löschen, anrufen), folgt NUR aus dem Satz des Menschen – vor dem ersten Modellaufruf.
   – Das Modell kennt Objekte nur über Kurznamen aus Suchergebnissen dieses Satzes; andere gibt es nicht.
   – Nach dem Lesen gespeicherter Inhalte wird jede Änderung erst nach Bestätigung gespeichert.
   – Kein Werkzeug schickt etwas nach außen. */
import type { Brief, Contact, Event, Id, Task } from '../web/src/core/model.js';
import { addDays, dayOf, daysBetween, nextOccurrence, occurrences, repeatWords } from '../web/src/core/calendar.js';
import { key, tokens, W } from './text.js';
import { zeit, type Zeit } from './zeit.js';
import type { Entwurf } from './entwurf.js';
import { amTag, finde, titel, type Ding, type Sorte, type Treffer } from './bezug.js';
import { aendereKontakt, ausfuehren, frei, legeUm, loesche, neueNotiz, tagText, uhrText, type Umfeld } from './tun.js';
import type { Schritt } from './lauf.js';
import type { Werkzeug } from './modell.js';
import { element, ELEMENTE, sagAussehen, type Aussehen, type Element } from '../web/src/core/aussehen.js';

/* ---------- Befugnis: allein aus dem Satz ---------- */
export interface Befugnis { anlegen: boolean; aendern: boolean; loeschen: boolean; anrufen: boolean; mehrere: boolean }
const stamm = (l: string) => l.split(' ').map(key);
const LOESCH = stamm('lösch entfern streich absag stornier cancel wegwerf wegmach rauswerf schmeiß'), AENDER = stamm('verschieb verleg schieb änder benenn umnenn verlänger verkürz kürz abhak hake ergänz vorzieh setz mach trag korrigier aktualisier leg pack schreib tausch stell markier'), ANLEG = stamm('anleg leg erstell trag eintrag notier schreib aufschreib merk speicher erinner plan vormerk hinzufüg füg neu reservier buch setz pack mach');
const RUF = stamm('ruf anruf angeruf telefonier verbind klingel');
const VERNEINT = W('nicht kein keine keinen keinem nie niemals');
export function befugnis(satz: string): Befugnis {
  const alle = tokens(satz), hat = (x: string) => alle.some((t) => t.t === x), nein = alle.some((t) => VERNEINT.has(t.t)) && !hat('vergiss') && !hat('vergessen');
  /* Verneinte Satzteile geben keine Erlaubnis: „Wir haben keinen Kaffee mehr, setz ihn auf die Liste“ erlaubt nur das Zweite */
  const teile: string[][] = [[]]; for (const x of alle) if (/^[,;.!?:]$/.test(x.raw)) teile.push([]); else teile.at(-1)!.push(x.t);
  const t = (nein ? teile.filter((x) => !x.some((y) => VERNEINT.has(y))) : teile).flat(), beginnt = (l: string[]) => t.some((x) => l.some((y) => x.startsWith(y)));
  const w0 = alle.find((x) => x.art === 'wort' && !W('hey hallo ordo unyo ok okay und also bitte').has(x.t))?.t ?? '', frage = nein || alle.some((x) => x.raw === '?') || W('was wann wo wer wie welche welcher welches wieviel wieviele warum wieso habe hab gibt ist sind').has(w0);
  const sagAb = (t.includes('sag') || t.includes('sage')) && t.includes('ab'), weg = t.includes('weg') || t.includes('raus');
  return { anlegen: !frage || beginnt(ANLEG), aendern: !frage || beginnt(AENDER), loeschen: beginnt(LOESCH) || sagAb || weg, anrufen: beginnt(RUF), mehrere: t.some((x) => W('alle alles sämtliche beide beiden allen und mehrere').has(x)) };
}

const S = (description: string) => ({ type: 'string', description }), ARTEN = { termin: 'event', aufgabe: 'task', notiz: 'note', liste: 'list', kontakt: 'contact' } as const;
const WANN = 'Zeitangabe mit den Worten aus dem Satz, zum Beispiel "Freitag um 15 Uhr". Nie selbst ausrechnen.';
export function werkzeugListe(b: Befugnis, post = false): Werkzeug[] {
  const o = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object', properties, required });
  return [
    { name: 'suchen', description: 'Findet Termine, Aufgaben, Notizen, Listen und Kontakte. Mit wann: was in dieser Zeit ansteht.', parameters: o({ text: S('Stichworte, zum Beispiel ein Name'), art: { type: 'string', enum: Object.keys(ARTEN) }, wann: S(WANN) }, []) },
    { name: 'freie_zeiten', description: 'Nennt freie Zeiten an einem Tag oder in einem Zeitraum.', parameters: o({ wann: S(WANN), minuten: { type: 'integer', description: 'Mindestdauer' } }, ['wann']) },
    ...(b.anlegen ? [{ name: 'anlegen', description: 'Legt genau einen neuen Eintrag an. Ein Termin braucht wann.', parameters: o({ art: { type: 'string', enum: Object.keys(ARTEN) }, text: S('Titel, Aufgabentext, Notiztext oder Name'), wann: S(WANN), liste: S('nur bei Aufgaben: Name der Liste'), telefon: S('nur bei Kontakten'), mail: S('nur bei Kontakten'), firma: S('nur bei Kontakten') }, ['art', 'text']) }] : []),
    ...(b.aendern ? [{ name: 'aendern', description: 'Ändert einen gefundenen Eintrag. Nur die Felder angeben, die sich ändern.', parameters: o({ id: S('Kurzname aus suchen, zum Beispiel t1'), text: S('neuer Titel oder Text'), wann: S(WANN), erledigt: { type: 'boolean' }, telefon: S('neue Nummer'), mail: S('neue Mailadresse'), firma: S('neue Firma') }, ['id']) }] : []),
    { name: 'aussehen', description: 'Ändert die Oberfläche von Unyo. ' + (Object.entries(ELEMENTE) as [string, Element][]).map(([k, e]) => `${k} = ${e.was} (${Object.keys(e.werte).join('|')})`).join('; ') + '.', parameters: o({ was: { type: 'string', enum: Object.keys(ELEMENTE) }, wert: { type: 'string' } }, ['was', 'wert']) },
    ...(b.anlegen ? [{ name: 'schreiben', description: 'Legt einen fertig formulierten Text (Mail, Brief, Protokoll, Zusammenfassung, Übersetzung) als Notiz ab. Fehlende Angaben als [Lücke].', parameters: o({ titel: S('kurze Überschrift oder Betreff'), text: S('der vollständige Text'), ...(post ? { an: S('nur für einen Brief: Kurzname des Kontakts aus suchen, zum Beispiel k1') } : {}) }, ['titel', 'text']) }] : []),
    ...(post ? [{ name: 'briefe', description: 'Liest Mails. Mit von: der Verlauf mit dieser Person. Ohne Angaben: ungelesene.', parameters: o({ von: S('Name oder Adresse'), text: S('Stichworte') }, []) }] : []),
    { name: 'kontakte', description: 'Kontakte in der Liste ordnen, Visitenkarten von Fotos einlesen, oder Kontakte weitergeben: als Excel-Tabelle, Newsletter-Liste (supermailer), ins iPhone oder als Datei. Mit gruppe nur die von einer Messe oder Firma. Der Mensch gibt frei.', parameters: o({ tu: { type: 'string', enum: ['ordnen', 'einlesen', 'weitergeben'] }, nach: { type: 'string', enum: ['name', 'treffen', 'firma', 'datum'] }, gruppe: S('Name der Messe oder Firma'), ziel: { type: 'string', enum: ['excel', 'supermailer', 'iphone', 'datei'] } }, ['tu']) },
    ...(b.loeschen ? [{ name: 'loeschen', description: 'Löscht gefundene Einträge. Der Mensch bestätigt vorher.', parameters: o({ ids: { type: 'array', items: { type: 'string' }, description: 'Kurznamen aus suchen' } }, ['ids']) }] : []),
    ...(b.anrufen ? [{ name: 'anrufen', description: 'Ruft einen gefundenen Kontakt an.', parameters: o({ id: S('Kurzname aus suchen, zum Beispiel k1') }, ['id']) }] : []),
  ];
}

export interface Antwort { inhalt: string; schritt?: Schritt; fehler?: boolean }
export class Werkbank {
  readonly kurz = new Map<string, { id: Id; k: Sorte }>();
  gelesen = false; gefunden = 0; gesucht = 0; belege: string;
  private zeitSatz: Zeit;
  constructor(private satz: string, readonly b: Befugnis, private u: Umfeld) { this.zeitSatz = zeit(satz, u.jetzt); this.belege = satz; }

  private name(e: Ding): string { for (const [n, x] of this.kurz) if (x.id === e.id) return n; const p = { event: 't', task: 'a', note: 'n', list: 'l', contact: 'k' }[e.k]; let i = 1; while (this.kurz.has(p + i)) i++; this.kurz.set(p + i, { id: e.id, k: e.k }); return p + i; }
  /** Ein Eintrag als Daten für das Modell; Zeiten sind schon in Worten, damit es nichts rechnen muss */
  eintrag(d: Entwurf, e: Ding, day?: string): Record<string, unknown> {
    const id = this.name(e), u = this.u, kz = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);
    switch (e.k) {
      case 'event': { const t = day ?? nextOccurrence(e, u.heute) ?? e.day; return { id, art: 'termin', titel: kz(e.title, 120), tag: tagText(t, u), ...(daysBetween(u.heute, t) < 0 ? { vorbei: true } : {}), uhrzeit: e.time ? uhrText(e.time, e.mins) : 'ganztägig', ...(e.repeat ? { wiederholung: repeatWords(e) } : {}), ...(e.place ? { ort: kz(e.place, 80) } : {}), ...(e.with?.length ? { mit: e.with.map((x) => d.get(x, 'contact')?.name).filter(Boolean) } : {}), ...(e.note ? { notiz: kz(e.note, 300) } : {}) }; }
      case 'task': return { id, art: 'aufgabe', text: kz(e.text, 200), erledigt: e.done, liste: d.get(e.list, 'list')?.title, ...(e.due ? { faellig: tagText(e.due, u) } : {}) };
      case 'note': return { id, art: 'notiz', text: kz(e.text, 700) };
      case 'list': { const ts = d.all('task').filter((t) => t.list === e.id).sort((a, b) => a.order - b.order); return { id, art: 'liste', titel: kz(e.title, 120), offen: ts.filter((t) => !t.done).slice(0, 25).map((t) => kz(t.text, 100)), erledigt: ts.filter((t) => t.done).length }; }
      case 'contact': return { id, art: 'kontakt', name: kz(e.name, 100), ...(e.firm ? { firma: e.firm } : {}), ...(e.role ? { rolle: e.role } : {}), ...(e.phone ? { telefon: e.phone } : {}), ...(e.email ? { mail: e.email } : {}), ...(e.met ? { kennengelernt: e.met } : {}), ...(e.mobil ? { mobil: e.mobil } : {}), ...(e.adresse ? { adresse: e.adresse } : {}), ...(e.note ? { notiz: kz(e.note, 300) } : {}) };
    }
  }
  private f(inhalt: string): Antwort { return { inhalt: JSON.stringify({ fehler: inhalt }), fehler: true }; }
  /** Zeitangabe prüfen: Der Parser rechnet, und die Zahlen müssen aus dem Satz (oder aus gefundenen Daten) stammen. */
  private wann(s: string, pflicht: boolean): Zeit | string {
    const z = zeit(s, this.u.jetzt); if (!z.fund) return pflicht ? `Die Zeitangabe "${s.slice(0, 40)}" verstehe ich nicht. Nimm die Worte aus dem Satz.` : z;
    if (z.unklar) return `Den Tag ${z.unklar} gibt es nicht.`; if (z.unmoeglich) return `Der Kalender kann ${z.unmoeglich} nicht wiederholen.`;
    const q = this.zeitSatz, gleich = (!z.day || z.day === q.day || z.day === this.u.heute && !q.day) && (!z.time || z.time === q.time) && (!z.mins || z.mins === q.mins) && JSON.stringify(z.schub) === JSON.stringify(q.schub);
    if (gleich) return z;
    const da = new Set(tokens(this.belege).map((t) => t.t)), fremd = tokens(s).filter((t) => t.art !== 'zeichen' && !W('am um von bis der die das den uhr und ab in im für').has(t.t) && !da.has(t.t));
    return fremd.length ? `Die Zeitangabe "${s.slice(0, 40)}" steht so nicht im Satz. Nimm genau die Worte aus dem Satz, ohne zu rechnen.` : z;
  }
  private ding(d: Entwurf, id: unknown): Ding | null { const x = typeof id === 'string' ? this.kurz.get(id.trim().toLowerCase()) : undefined; return x ? (d.get(x.id, x.k) as Ding | undefined) ?? null : null; }

  /** Führt einen Aufruf auf dem Entwurf aus. Jeder Schritt lässt sich später auf einem frischen Entwurf wiederholen. */
  rufe(d: Entwurf, name: string, args: unknown): Antwort {
    if (!args || typeof args !== 'object' || Array.isArray(args)) return this.f('Die Angaben waren kein gültiges JSON. Bitte noch einmal.');
    const a = args as Record<string, unknown>, txt = (k: string, max = 4000): string => (typeof a[k] === 'string' ? (a[k] as string).trim().slice(0, max) : typeof a[k] === 'number' ? String(a[k]) : ''), u = this.u;
    const lies = (es: Record<string, unknown>[], mehr = 0): Antwort => { this.gesucht++; this.gefunden += es.length; if (es.length) this.gelesen = true; const s = JSON.stringify({ treffer: es, ...(mehr > 0 ? { weitere: mehr } : {}), ...(es.length ? {} : { hinweis: 'Nichts gefunden.' }) }); this.belege += '\n' + s; return { inhalt: s }; };
    const unerlaubt = (was: string) => this.f(`${was} war nicht verlangt und ist nicht erlaubt.`), unbekannt = (x: unknown) => this.f(`Den Eintrag "${String(x).slice(0, 30)}" gibt es nicht. Suche zuerst und nimm die id aus dem Ergebnis.`);
    switch (name) {
      case 'suchen': {
        const art = ARTEN[txt('art').toLowerCase() as keyof typeof ARTEN], wo = txt('text', 200), w = txt('wann', 120), so: Sorte[] = art ? [art] : ['event', 'task', 'note', 'list', 'contact'];
        const worte = tokens(wo).filter((t) => t.art !== 'zeichen' && !W('der die das den mit von und in am termin termine aufgabe aufgaben notiz notizen kontakt kontakte liste listen').has(t.t));
        let z: Zeit | null = null; if (w) { const r = this.wann(w, true); if (typeof r === 'string') return this.f(r); z = r; }
        if (z?.day && !worte.length) {
          const von = z.day, bis = z.bis ?? von, os = so.includes('event') ? occurrences(d.all('event'), von, bis).filter((o) => !z.teil || amTag(o.event, { ...z, day: o.day, bis: undefined })) : [], as = so.includes('task') ? d.all('task').filter((t) => t.due && !t.done && t.due <= bis && (t.due >= von || von === u.heute)) : [];
          return lies([...os.map((o) => this.eintrag(d, o.event, o.day)), ...as.map((t) => this.eintrag(d, t))].slice(0, 25), os.length + as.length - 25);
        }
        if (!worte.length) { if (!art) return this.f('Gib text, art oder wann an.'); const es = d.all(art) as Ding[]; const s = art === 'event' ? (es as Event[]).map((e) => ({ e, n: nextOccurrence(e, u.heute) })).filter((x) => x.n).sort((x, y) => x.n!.localeCompare(y.n!)).map((x) => x.e) : art === 'task' ? (es as Task[]).filter((t) => !t.done) : es; return lies(s.slice(0, 15).map((e) => this.eintrag(d, e)), s.length - 15); }
        let t = finde(d, worte, so, u.heute); if (z?.day) t = t.flatMap((x): Treffer[] => { if (x.e.k !== 'event') return x.e.k === 'task' && x.e.due !== z.day ? [] : [x]; const day = amTag(x.e, z); return day ? [{ ...x, day }] : []; });
        return lies(t.slice(0, 8).map((x) => this.eintrag(d, x.e, x.day)), t.length - 8);
      }
      case 'aussehen': {
        const e = element(txt('was')), v = txt('wert').toLowerCase(); if (!e) return this.f('was muss eines sein von: ' + Object.keys(ELEMENTE).join(', ')); const k = Object.hasOwn(e.werte, v) ? v : Object.entries(e.werte).find(([, l]) => l.toLowerCase() === v)?.[0]; if (!k) return this.f(`wert muss eines sein von: ${Object.keys(e.werte).join(', ')}`);
        const aendern = { [txt('was')]: k } as Aussehen; return this.schreib(d, () => ({ k: 'sag', text: sagAussehen(aendern), refs: [], verstanden: true, wirkung: { art: 'aussehen', aendern } }));
      }
      case 'schreiben': {
        if (!this.b.anlegen) return unerlaubt('Schreiben'); const t = txt('titel', 120), text = txt('text', 12000); if (!text) return this.f('text fehlt.');
        if (txt('an')) { const c = this.ding(d, a.an); if (!c || c.k !== 'contact') return unbekannt(a.an); if (!c.email) return this.f(`Bei ${c.name} steht keine Mailadresse.`); const id = c.id, n = c.name; return this.schreib(d, () => ({ k: 'sag', text: `Der Brief an ${n} ist vorbereitet. Lies ihn, dann schick ihn ab.`, refs: [id], verstanden: true, wirkung: { art: 'brief', an: id, betreff: t, text } })); }
        return this.schreib(d, (x, v) => { const n = neueNotiz(x, v, t ? `${t}\n\n${text}` : text); return { k: 'ok', text: `„${t || 'Text'}“ liegt auf der Fläche. Bitte lies ihn, bevor du ihn benutzt.`, refs: [n.id] }; });
      }
      case 'briefe': {
        const von = key(txt('von', 120)), w = tokens(txt('text', 200)).filter((t) => t.art !== 'zeichen').map((t) => t.t), wer = new Map(d.all('contact').filter((c) => c.email).map((c) => [c.email!.trim().toLowerCase(), c.name])), nah = (b: Brief) => (b.ordner === 'ein' ? [b.von] : b.an).map((x) => key(`${x.n} ${x.a} ${wer.get(x.a) ?? ''}`)).join(' ');
        const alle = d.all('brief').filter((b) => (von ? von.split(/\s+/).every((v) => nah(b).includes(v)) : w.length || (b.neu && !b.rund)) && w.every((x) => key(b.betreff + ' ' + b.text).includes(x))).sort((x, y) => y.created - x.created), kz = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);
        return lies(alle.slice(0, 6).map((b) => ({ art: 'brief', richtung: b.ordner === 'ein' ? 'erhalten' : 'geschickt', von: b.von.n || b.von.a, an: b.an.map((x) => x.n || x.a).slice(0, 5), tag: tagText(dayOf(new Date(b.created)), u), betreff: kz(b.betreff, 120), text: kz(b.text, 1200), ...(b.neu ? { ungelesen: true } : {}) })), alle.length - 6);
      }
      case 'kontakte': {
        const tu = txt('tu').toLowerCase(), nach = txt('nach').toLowerCase(), ziel = txt('ziel').toLowerCase(), g = txt('gruppe', 200), cs = d.all('contact'); if (!['ordnen', 'einlesen', 'weitergeben'].includes(tu)) return this.f('tu muss ordnen, einlesen oder weitergeben sein.'); let wer = '', n = cs.length;
        if (g) { const q = key(g), t = [...new Set(cs.map((c) => c.met?.trim() ?? ''))].filter(Boolean), f = [...new Set(cs.map((c) => c.firm?.trim() ?? ''))].filter(Boolean), nah = (l: string[]) => l.find((x) => key(x) === q) ?? (l.filter((x) => key(x).includes(q)).length === 1 ? l.find((x) => key(x).includes(q)) : undefined), a1 = nah(t), a2 = a1 ? undefined : nah(f); if (!a1 && !a2) return this.f(`Die Gruppe "${g.slice(0, 60)}" gibt es nicht. Treffen: ${t.slice(0, 20).join(', ') || 'keine'}. Firmen: ${f.slice(0, 20).join(', ') || 'keine'}.`); wer = a1 ? 't:' + a1 : 'f:' + a2; n = cs.filter((c) => (a1 ? c.met?.trim() === a1 : c.firm?.trim() === a2)).length; }
        if (tu !== 'einlesen' && !n) return this.f('Es gibt noch keine Kontakte.'); const w = { art: 'kontakte' as const, tu: tu as 'ordnen', ...(['name', 'treffen', 'firma', 'datum'].includes(nach) ? { nach: nach as 'name' } : {}), ...(wer ? { wer } : {}), ...(['excel', 'supermailer', 'iphone', 'datei'].includes(ziel) ? { ziel: ziel as 'excel' } : {}) };
        return this.schreib(d, () => ({ k: 'sag', text: tu === 'einlesen' ? 'Wähle die Fotos aus.' : tu === 'ordnen' ? 'Die Kontakte sind geordnet.' : `${n} ${n === 1 ? 'Kontakt ist' : 'Kontakte sind'} vorbereitet. Schau kurz drüber und gib sie frei.`, refs: [], verstanden: true, wirkung: w }));
      }
      case 'freie_zeiten': {
        const r = this.wann(txt('wann', 120) || 'heute', true); if (typeof r === 'string') return this.f(r); const mins = Math.min(600, Math.max(5, Number(a.minuten) || r.mins || 30)), tage: string[] = []; for (let x = r.day ?? u.heute; x <= (r.bis ?? r.day ?? u.heute) && tage.length < 7; x = addDays(x, 1)) tage.push(x);
        const s = JSON.stringify({ frei: tage.map((t) => ({ tag: tagText(t, u), zeiten: frei(d, u, t, mins).map((f) => `${f.from}–${f.to}`) })) }); this.belege += '\n' + s; this.gesucht++; this.gefunden++; return { inhalt: s };
      }
      case 'anlegen': {
        if (!this.b.anlegen) return unerlaubt('Anlegen'); const art = txt('art').toLowerCase() as keyof typeof ARTEN, text = txt('text'); if (!ARTEN[art]) return this.f('art muss termin, aufgabe, notiz, liste oder kontakt sein.'); if (!text) return this.f('text fehlt.');
        let z: Zeit = { rest: [], fund: false }; const w = txt('wann', 120); if (w && art !== 'notiz' && art !== 'liste' && art !== 'kontakt') { const r = this.wann(w, true); if (typeof r === 'string') return this.f(r); z = r; }
        if (art === 'termin' && !z.day && !z.time && !z.repeat && !z.teil) return this.f(this.zeitSatz.day || this.zeitSatz.time ? 'wann fehlt. Nimm die Zeitangabe aus dem Satz.' : 'Für einen Termin fehlt die Zeit. Frag den Menschen danach.');
        if (art === 'aufgabe' && !z.fund && (this.zeitSatz.day) && !this.zeitSatz.bis) return this.f('Im Satz steht eine Zeitangabe. Gib sie als wann an.');
        const da = tokens(this.satz).map((t) => t.t).join(''), erfunden = (s: string) => !da.includes(key(s).replace(/[^a-z0-9]/g, '')) && !key(this.satz).replace(/[^a-z0-9@.]/g, '').includes(key(s).replace(/[^a-z0-9@.]/g, ''));
        for (const f of ['telefon', 'mail', 'firma'] as const) if (txt(f) && erfunden(txt(f))) return this.f(`${f} steht nicht im Satz. Erfinde nichts.`);
        return this.schreib(d, art === 'notiz' ? (x, v) => { const n = neueNotiz(x, v, text); return { k: 'ok', text: `Notiz angelegt: „${text.length > 80 ? text.slice(0, 79) + '…' : text}“.`, refs: [n.id] }; }
          : art === 'liste' ? (x, v) => ausfuehren(x, v, { a: 'liste', name: text, punkte: [] }) : art === 'kontakt' ? (x, v) => ausfuehren(x, v, { a: 'kontakt', name: text.slice(0, 100), neu: true, ...(txt('telefon') ? { phone: txt('telefon', 40) } : {}), ...(txt('mail') ? { email: txt('mail', 120) } : {}), ...(txt('firma') ? { firm: txt('firma', 100) } : {}) })
          : (x, v) => ausfuehren(x, v, { a: 'anlegen', art, text: text.slice(0, 300), z: structuredClone(z), ...(txt('liste') ? { liste: { name: txt('liste', 80) } } : {}) }));
      }
      case 'aendern': {
        if (!this.b.aendern) return unerlaubt('Ändern'); const e = this.ding(d, a.id); if (!e) return unbekannt(a.id); let z: Zeit | null = null; const w = txt('wann', 120), text = txt('text'); if (w) { const r = this.wann(w, true); if (typeof r === 'string') return this.f(r); z = r; }
        const kp = { ...(txt('telefon') ? { phone: txt('telefon', 40) } : {}), ...(txt('mail') ? { email: txt('mail', 120) } : {}), ...(txt('firma') ? { firm: txt('firma', 100) } : {}) }, erl = typeof a.erledigt === 'boolean' ? a.erledigt : a.erledigt === 'true' ? true : a.erledigt === 'false' ? false : undefined;
        if (!z && !text && erl === undefined && !Object.keys(kp).length) return this.f('Es fehlt, was sich ändern soll.'); if (erl !== undefined && e.k !== 'task') return this.f('Nur Aufgaben lassen sich abhaken.'); if (z && e.k !== 'event' && e.k !== 'task') return this.f('Dieser Eintrag hat keine Zeit.'); if (Object.keys(kp).length && e.k !== 'contact') return this.f('Diese Angaben gibt es nur bei Kontakten.');
        const id = e.id, k = e.k;
        return this.schreib(d, (x, v) => {
          const c = x.get(id, k) as Ding | undefined; if (!c) return { k: 'sag', text: 'Den Eintrag gibt es nicht mehr.', verstanden: false }; const alt = titel(c), sätze: string[] = []; let refs = [id];
          if (c.k === 'contact') return aendereKontakt(x, c as Contact, { ...kp, ...(text ? { name: text.slice(0, 100) } : {}) });
          if (text) { if (c.k === 'note') x.tx.patch(id, 'note', { text }); else if (c.k === 'task') x.tx.patch(id, 'task', { text: text.slice(0, 300) }); else x.tx.patch(id, c.k as 'event', { title: text.slice(0, 200) }); sätze.push(`„${alt}“ heißt jetzt „${text.slice(0, 80)}“.`); }
          if (c.k === 'task') { if (erl !== undefined) { x.tx.patch(id, 'task', erl ? { done: true, doneAt: v.jetzt.getTime() } : { done: false, doneAt: undefined }); sätze.push(`${erl ? 'Erledigt' : 'Wieder offen'}: „${titel(x.get(id, 'task')!)}“.`); } if (z?.day) { x.tx.patch(id, 'task', { due: z.day }); sätze.push(`„${titel(x.get(id, 'task')!)}“ ist jetzt fällig ${tagText(z.day, v)}.`); } }
          if (c.k === 'event' && z) { const ev = x.get(id, 'event')!, r = legeUm(x, v, { e: ev, p: 1, day: nextOccurrence(ev, v.heute) ?? ev.day }, z); if (r.k !== 'ok') return r; sätze.push(r.text); refs = r.refs; }
          return { k: 'ok', text: sätze.join(' '), refs };
        });
      }
      case 'loeschen': {
        if (!this.b.loeschen) return unerlaubt('Löschen'); const ids = Array.isArray(a.ids) ? a.ids : typeof a.ids === 'string' ? a.ids.split(/[\s,]+/) : a.id ? [a.id] : []; if (!ids.length) return this.f('ids fehlt.');
        const es = ids.map((i) => this.ding(d, i)); const f = es.findIndex((e) => !e); if (f >= 0) return unbekannt(ids[f]); if (es.length > 1 && !this.b.mehrere) return this.f('Verlangt war nur ein Eintrag. Lösche nur den gemeinten.');
        const w = [...new Map(es.map((e) => [e!.id, { id: e!.id, k: e!.k }])).values()]; return this.schreib(d, (x, v) => { const ts = w.map((o) => x.get(o.id, o.k) as Ding | undefined).filter((e): e is Ding => !!e); return ts.length ? loesche(x, v, ts.map((e) => ({ e, p: 1, ...(e.k === 'event' ? { day: nextOccurrence(e, v.heute) ?? e.day } : {}) }))) : { k: 'sag', text: 'Das gibt es nicht mehr.', verstanden: false }; });
      }
      case 'anrufen': { if (!this.b.anrufen) return unerlaubt('Anrufen'); const e = this.ding(d, a.id); if (!e || e.k !== 'contact') return unbekannt(a.id); const id = e.id, n = e.name; return this.schreib(d, () => ({ k: 'sag', text: `Ich rufe ${n} an.`, refs: [id], verstanden: true, wirkung: { art: 'anruf', id } })); }
      default: return this.f(`Das Werkzeug "${name.slice(0, 30)}" gibt es nicht.`);
    }
  }
  private schreib(d: Entwurf, schritt: Schritt): Antwort { const r = schritt(d, this.u); if (r.k === 'sag' && !r.verstanden) return this.f(r.text); return { inhalt: JSON.stringify(r.k === 'wahl' ? { rueckfrage: r.text } : { vorgemerkt: r.text }), schritt }; }
}
