/* ORDO KI: ein Vertrag, zwei Stufen. Klare Sätze laufen sofort über feste Regeln; nur was die nicht sicher verstehen, geht an das
   Modell auf diesem Rechner – falls eines eingestellt ist. Verbindungen ins Internet gibt es hier nicht. */
import type { Assistant, AssistantDeps, AssistantStatus, Reply } from '../web/src/core/ports.js';
import { teile, verstehe, type Verstanden } from './absicht.js';
import { ausfuehren } from './tun.js';
import { laufe, type Gedaechtnis } from './lauf.js';
import { frageModell } from './schleife.js';
import { modelle, pruefeAdresse, STANDARD_ADRESSE } from './modell.js';
import { BROWSER_MODELLE, IM_BROWSER } from './browser.js';
import { vorschlaege } from './vorschlaege.js';
export { BROWSER_MODELLE, browserAbbrechen, browserEntfernen, browserLaden, browserStand, imBrowserDabei, IM_BROWSER } from './browser.js';
export { pruefeAdresse, STANDARD_ADRESSE } from './modell.js';
export { GRUNDSAETZE } from './grundsaetze.js';

const OHNE_MODELL = ' Freie Sätze, Texte und Änderungen am Aussehen versteht ORDO mit dem Sprachmodell; einschalten kannst du es in den Einstellungen.';
const NICHTVERSTANDEN = 'Das habe ich nicht verstanden. Es wurde nichts geändert. Versuch es zum Beispiel so: „Zahnarzt morgen um 15 Uhr“ oder „Milch auf die Einkaufsliste“.';
const MAX_ZEICHEN = 4000;

/** Tag weiterreichen („morgen um 15 Uhr A und um 17 Uhr B“); eine übrig gebliebene Uhrzeit heißt: nicht verstanden, statt sie zu verschlucken */
function mitTag(vs: (Verstanden | null)[]): (Verstanden | null)[] {
  let tag: string | undefined;
  return vs.map((v) => { const a = v?.absicht; if (a?.a !== 'anlegen' || a.art === 'notiz') return v; if (a.z.zweite) return null; if (a.z.day) tag = a.z.day; else if (tag && a.z.time && !a.z.repeat) a.z.day = tag; return v; });
}

export function createAssistant(deps: AssistantDeps): Assistant {
  const g: Gedaechtnis = { zuletzt: [] }, jetzt = () => deps.now?.() ?? new Date();
  const ein = () => deps.store.all('settings')[0]?.ai, modellAn = () => { const a = ein(); return a?.on && a.model ? { url: a.url || STANDARD_ADRESSE, model: a.model } : null; };

  return {
    async ask(text, signal, onText): Promise<Reply> {
      const satz = text.trim().slice(0, MAX_ZEICHEN); if (!satz) return { kind: 'unknown', text: 'Schreib oder sag mir, was ansteht.' };
      if (signal?.aborted) return { kind: 'unknown', text: 'Abgebrochen. Es wurde nichts geändert.' };
      const ts = teile(satz), vs = mitTag(ts.map((t) => verstehe(t, jetzt()))), alle = vs.every((v): v is Verstanden => !!v), m = modellAn(), kurz = satz.length > 60 ? satz.slice(0, 59) + '…' : satz;
      const regeln = (): Reply => alle ? laufe(deps, g, vs.map((v) => (d, u) => ausfuehren(d, u, v!.absicht)), kurz) : { kind: 'unknown', text: vs.length > 1 && vs.some(Boolean) ? 'Einen Teil davon habe ich nicht verstanden, deshalb habe ich nichts geändert. Sag es bitte in zwei Sätzen.' : NICHTVERSTANDEN };
      if (!m) { const r = regeln(); return r.kind === 'unknown' && r.text === NICHTVERSTANDEN ? { ...r, text: 'Das habe ich nicht verstanden, geändert wurde nichts.' + OHNE_MODELL } : r; }
      if (alle && vs.every((v) => v!.sicher)) { const r = regeln(); if (r.kind !== 'unknown') return r; }
      const r = await frageModell(deps, g, m, satz, kurz, signal, onText);
      if (r.reply) return r.reply;
      /* Modell nicht erreichbar oder ratlos: die Regeln versuchen es, und der Grund wird genannt */
      const e = regeln(); return { ...e, text: e.kind === 'unknown' ? r.grund : `${e.text}\n${r.grund}` };
    },
    async status(): Promise<AssistantStatus> {
      const m = modellAn(); if (!m) return { mode: 'regeln', text: 'Ohne Modell: ORDO versteht klare Sätze sofort.' };
      const a = pruefeAdresse(m.url); if (!a) return { mode: 'regeln', text: 'Die Adresse gehört nicht zu diesem Rechner. ORDO spricht nur mit einem Modell unter 127.0.0.1 oder localhost.' };
      const l = await modelle(a);
      if (a === IM_BROWSER) { const b = BROWSER_MODELLE.find((x) => x.id === m.model); return l.namen.includes(m.model) ? { mode: 'modell', model: b?.name, text: `Das Modell „${b?.name}“ läuft in diesem Browser.` } : { mode: 'regeln', text: 'Das Modell ist auf diesem Gerät noch nicht geladen.' }; }
      if (!l.erreicht) return { mode: 'regeln', text: 'Das Modell auf diesem Rechner antwortet nicht. Läuft Ollama? Klare Sätze gehen trotzdem.' };
      return l.namen.includes(m.model) ? { mode: 'modell', model: m.model, text: `Modell ${m.model} auf diesem Rechner.` } : { mode: 'regeln', text: `Das Modell ${m.model} ist auf diesem Rechner nicht vorhanden.` };
    },
    async models() { const a = pruefeAdresse(ein()?.url || STANDARD_ADRESSE); return a ? (await modelle(a)).namen : []; },
    suggest: (p) => vorschlaege(deps.store, jetzt(), p),
  };
}
