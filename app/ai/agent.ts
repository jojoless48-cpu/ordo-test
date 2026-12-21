/* ORDO KI-Ablauf: Satz → Modell schlägt Aktionen vor → Schema prüfen → Grundsätze prüfen → ausführen oder nachfragen.
   Jede ausgeführte Änderung kann rückgängig gemacht werden. */
import { actions, type State } from './actions.js';
import { check, type Verdict } from './principles.js';
import { SYSTEM_PROMPT, type Engine } from './engine.js';

export interface Proposal { action: string; title: string; args: any; verdict: Verdict; error?: string }
export interface RunResult { text: string; proposals: Proposal[] }

export async function plan(engine: Engine, userText: string, S: State): Promise<RunResult> {
  const r = await engine.complete(SYSTEM_PROMPT + '\n\nAktuelle Einstellungen (Auszug): ' + JSON.stringify({ cfg: S.cfg ?? {}, settings: S.settings ?? {} }).slice(0, 3000), userText);
  return { text: r.text, proposals: validate(r.calls, S) };
}

/* Prüft vorgeschlagene Aufrufe: Aktion bekannt? Angaben gültig? Grundsätze? (synchron, ohne Modell) */
export function validate(calls: { name: string; args: unknown }[], S: State): Proposal[] {
  const proposals: Proposal[] = [];
  for (const c of calls.slice(0, 5)) {
    const def = (actions as Record<string, { title: string; schema: { safeParse: (x: unknown) => { success: boolean; data?: any; error?: { issues: { message: string }[] } } } }>)[c.name];
    if (!def) { proposals.push({ action: c.name, title: c.name, args: c.args, verdict: { level: 'block', reasons: ['Diese Aktion gibt es in ORDO nicht.'] } }); continue; }
    const p = def.schema.safeParse(c.args);
    if (!p.success) { proposals.push({ action: c.name, title: def.title, args: c.args, verdict: { level: 'block', reasons: ['Die Angaben waren unvollständig oder ungültig.'] }, error: p.error?.issues[0]?.message }); continue; }
    proposals.push({ action: c.name, title: def.title, args: p.data, verdict: check(c.name, p.data, S) });
  }
  return proposals;
}

/* Führt freigegebene Vorschläge aus. warn nur mit confirm=true, block nie. Gibt Rückgängig-Stand zurück. */
export function execute(S: State, proposals: Proposal[], confirmWarn: boolean): { done: string[]; skipped: string[]; undo: string } {
  const undo = JSON.stringify({ cfg: S.cfg ?? null, settings: S.settings ?? null });
  const done: string[] = [], skipped: string[] = [];
  for (const p of proposals) {
    if (p.verdict.level === 'block' || (p.verdict.level === 'warn' && !confirmWarn)) { skipped.push(p.title); continue; }
    done.push((actions as Record<string, { apply: (S: State, a: any) => string }>)[p.action]!.apply(S, p.args));
  }
  return { done, skipped, undo };
}
export function undoTo(S: State, undo: string) { const u = JSON.parse(undo); if (u.cfg === null) delete S.cfg; else S.cfg = u.cfg; if (u.settings === null) delete S.settings; else S.settings = u.settings; }
