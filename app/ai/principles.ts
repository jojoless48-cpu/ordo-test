/* ORDO Grundsätze als feste Regeln. Sie laufen VOR jeder KI-Aktion und unabhängig vom Modell.
   ok = ausführen · warn = Hinweis, Ausführen nur nach Bestätigung · block = nicht möglich */
export type Level = 'ok' | 'warn' | 'block';
export interface Verdict { level: Level; reasons: string[] }

export const PRINCIPLES = [
  'Nichts verlässt das Konto ohne Vorschau und Bestätigung in der Schleuse.',
  'Verschlüsselung und Schutz des Kontos lassen sich nicht abschalten.',
  'Keine heimliche Weitergabe, keine Analyse von Personen ohne deren Wissen.',
  'Extrem minimalistisch: nur Nötiges sichtbar, nichts blinkt, nichts drängt.',
  'Nichts wird still gelöscht oder überschrieben.',
] as const;

const OUT = new Set(['mail_senden', 'nachricht_senden', 'teilen']);
const SPY = /(heimlich|ohne (dass|das) .{0,20}merkt|überwach|ausspionier|tracken|standort von|mitlesen)/i;

export function check(action: string, args: any, S: Record<string, any> = {}): Verdict {
  const block: string[] = [], warn: string[] = [];
  if (action === 'setting_set') {
    if (['encryption', 'twofactor', 'gate'].includes(args.key) && (args.value === false || args.value === 'aus' || args.value === 'off'))
      block.push('Verschlüsselung, zweiter Faktor und Schleuse gehören zu den Grundsätzen von ORDO und lassen sich nicht abschalten.');
    if (args.key === 'telemetry' && (args.value === true || args.value === 'an')) block.push('ORDO sendet keine Nutzungsdaten nach außen.');
    if (args.key === 'sharing_default' && /alle|öffentlich|public/i.test(String(args.value))) block.push('Teilen ist nie standardmäßig offen; jede Freigabe geht einzeln durch die Schleuse.');
  }
  if (action === 'automation_create') {
    const t = args.then ?? {};
    if (OUT.has(t.action)) {
      if (t.confirmEachTime === false) block.push('Automationen dürfen nichts ohne Bestätigung nach außen senden. Jede Sendung läuft über die Schleuse.');
      else warn.push('Diese Automation schickt etwas nach außen. Sie bereitet es nur vor; du bestätigst jedes Mal in der Schleuse.');
    }
    if (args.when?.trigger === 'täglich' && !args.when?.time) warn.push('Ohne Uhrzeit läuft die Automation morgens um 08:00.');
  }
  if (action === 'automation_toggle' && args.mode === 'löschen') warn.push('Die Automation wird gelöscht. Du kannst das rückgängig machen.');
  if (action === 'contacts_remove_filter') warn.push('Der Filter wird entfernt (rückgängig möglich).');
  const text = JSON.stringify(args ?? {});
  if (SPY.test(text)) block.push('Heimliches Beobachten oder Auswerten anderer Personen widerspricht den Grundsätzen von ORDO.');
  if (action === 'view_set' && args.density === 'luftig' && (S.cfg?.views?.[args.app]?.density === 'luftig')) warn.push('Die Ansicht ist schon luftig.');
  const n = (S.cfg?.contactFilters ?? []).length;
  if (action === 'contacts_add_filter' && n >= 8) warn.push('Du hast schon viele Filter. Weniger ist übersichtlicher.');
  return block.length ? { level: 'block', reasons: block } : warn.length ? { level: 'warn', reasons: warn } : { level: 'ok', reasons: [] };
}
