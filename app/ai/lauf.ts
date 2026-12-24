/* Lauf: mehrere Schritte eines Satzes auf EINEM Entwurf, Rückfragen dazwischen, am Ende ein Rückgängig-Schritt.
   Änderungen zuerst speichern, dann erst Wirkungen an der Oberfläche. */
import type { Id } from '../web/src/core/model.js';
import type { AssistantDeps, Reply } from '../web/src/core/ports.js';
import { Entwurf } from './entwurf.js';
import { umfeld, type Erg, type Umfeld, type Wirkung } from './tun.js';

export type Schritt = (d: Entwurf, u: Umfeld) => Erg;
export interface Gedaechtnis { zuletzt: Id[] }
const VERALTET = 'Inzwischen hat sich etwas geändert. Es wurde nichts gespeichert. Sag es bitte noch einmal.';

export function wirke(deps: AssistantDeps, w: Wirkung): string | null {
  switch (w.art) {
    case 'anruf': deps.ui.startCall(w.id); return null;
    case 'zeigen': deps.ui.show(w.ziel === 'kalender' ? { view: 'kalender', ...(w.day ? { day: w.day } : {}) } : { view: w.ziel }); return null;
    case 'kontakte': { const { art: _a, ...x } = w; deps.ui.kontakte?.(x); return null; }
    case 'brief': deps.ui.schreibe?.(w.an, w.betreff, w.text); return null;
    case 'fokus': deps.ui.focus(w.id); return null;
    case 'aussehen': deps.store.change('Aussehen', (tx) => { const s = deps.store.all('settings')[0]; if (s) tx.patch(s.id, 'settings', { aussehen: { ...s.aussehen, ...w.aendern } }); }); return null;
    case 'undo': { const l = deps.store.undo(); return l === null ? 'Es gibt nichts zurückzunehmen.' : `Zurückgenommen: ${l}`; }
    case 'redo': { const l = deps.store.redo(); return l === null ? 'Es gibt nichts wiederherzustellen.' : `Wiederhergestellt: ${l}`; }
  }
}
/** Übernimmt einen fertigen Entwurf; `frage` = erst nach Bestätigung */
export function abschluss(deps: AssistantDeps, g: Gedaechtnis, d: Entwurf, label: string, text: string, refs: Id[], frage?: string, wirkungen: Wirkung[] = []): Reply {
  const los = (): Reply => {
    if (!d.uebernehmen(label)) return { kind: 'unknown', text: VERALTET };
    for (const w of wirkungen) wirke(deps, w); g.zuletzt = refs; return { kind: 'done', text, ...(refs.length ? { refs } : {}) };
  };
  if (!frage) return los();
  let fertig: Reply | null = null; return { kind: 'confirm', text: frage, run: async () => (fertig ??= los()) };   // zweimal drücken ändert nur einmal
}
export function laufe(deps: AssistantDeps, g: Gedaechtnis, schritte: Schritt[], label: string, modell?: { gelesen: boolean }): Reply {
  const u = umfeld(deps.now?.() ?? new Date(), g.zuletzt, deps.sicht?.()), d = new Entwurf(deps.store), texte: string[] = [], fragen: string[] = [], wirk: Wirkung[] = []; let refs: Id[] = [], getan = false;
  for (const [i, s] of schritte.entries()) {
    const r = s(d, u);
    if (r.k === 'wahl') return r.optionen.length ? { kind: 'choose', text: r.text, options: r.optionen.map((o) => ({ label: o.label, run: async () => laufe(deps, g, [...schritte.slice(0, i), o.weiter, ...schritte.slice(i + 1)], label, modell) })) } : { kind: 'unknown', text: r.text };
    if (r.k === 'sag') {
      if (!r.verstanden) return { kind: 'unknown', text: schritte.length > 1 ? `${r.text} Ich habe den ganzen Satz nicht ausgeführt.` : r.text };
      if (r.wirkung) wirk.push(r.wirkung); texte.push(r.text); if (r.refs) { refs.push(...r.refs); u.zuletzt = r.refs; } continue;
    }
    getan = true; texte.push(r.text); refs.push(...r.refs); if (r.frage) fragen.push(r.frage); if (r.wirkung) wirk.push(r.wirkung); if (r.refs.length) u.zuletzt = r.refs;
  }
  const look = wirk.filter((w): w is Extract<Wirkung, { art: 'aussehen' }> => w.art === 'aussehen'); if (look.length > 1) { const eins = Object.assign({}, ...look.map((w) => w.aendern)); wirk.splice(0, wirk.length, ...wirk.filter((w) => w.art !== 'aussehen'), { art: 'aussehen', aendern: eins }); } // ein Satz, ein Rückgängig
  refs = [...new Set(refs)]; const text = texte.join('\n');
  if (modell) {                                                                    // Vorschlag eines Modells: Überschreiben, Mehreres, Anrufe und alles nach dem Lesen fremder Texte nur mit Bestätigung
    const m = d.umfang, anruf = wirk.some((w) => w.art === 'anruf');
    if (!fragen.length && (m.geaendert || m.geloescht || schritte.length > 1 || anruf || (getan && modell.gelesen))) fragen.push(`${text}\nSo übernehmen?`);
    else if (fragen.length && schritte.length > 1) fragen.push(text);
    if (getan || anruf) return abschluss(deps, g, d, label, text, refs, fragen.join('\n') || undefined, wirk);
  }
  if (getan) return abschluss(deps, g, d, label, text, refs, fragen.length ? (schritte.length > 1 ? `${text}\nAlles so ausführen?` : fragen.join(' ')) : undefined, wirk);
  let t = text; for (const w of wirk) t = wirke(deps, w) ?? t;
  if (refs.length) g.zuletzt = refs;
  const tat = wirk.filter((w) => w.art !== 'fokus');
  return { kind: tat.length ? 'done' : 'answer', text: t, ...(tat.length && tat.every((w) => ['anruf', 'zeigen', 'brief', 'kontakte'].includes(w.art)) ? { fest: true as const } : {}), ...(refs.length ? { refs } : {}) };
}
