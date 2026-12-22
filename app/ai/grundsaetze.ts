/* Grundsätze als feste Regeln. Sie laufen VOR allem anderen und unabhängig vom Modell.
   Geprüft wird, was der Mensch von ORDO verlangt – nicht, was er sich notieren will. */
import { key, W, type Tok } from './text.js';

export const GRUNDSAETZE = [
  'Nichts verlässt das Konto ohne deine Freigabe in der Schleuse.',
  'Verschlüsselung, Schleuse und Protokoll lassen sich nicht abschalten.',
  'Keine heimliche Überwachung und keine heimlichen Aufnahmen.',
  'Nichts wird still gelöscht oder überschrieben.',
] as const;

const SCHUTZ = W('verschlüsselung schleuse protokoll passwortschutz tresor freigabe'), SCHUTZTEIL = W('verschlüssel schleus');
const AUS = W('aus ab weg ausschalten abschalten ausstellen abstellen deaktivieren deaktiviere deaktivier umgehen umgehe umgeh überspringen überspringe überspring entfernen entferne entfern abschaffen ohne lösche lösch löschen ignorieren ignoriere');
const HEIMLICH = W('heimlich unbemerkt heimliche heimlichen verdeckt');
const SPITZEL = ['überwach', 'ausspionier', 'spionier', 'bespitzel', 'abhör', 'mitlausch', 'belausch', 'stalk'].map(key);
const BEOBACHTEN = ['aufnehm', 'aufzeichn', 'mitles', 'mithör', 'aufnahm', 'orte', 'orten', 'track', 'beobacht', 'verfolg', 'mitschneid', 'mitschnitt'].map(key);

/** Grund der Ablehnung oder null */
export function verboten(ts: readonly Tok[]): string | null {
  const t = ts.map((x) => x.t), hat = (s: Set<string>) => t.some((x) => s.has(x)), teil = (l: string[]) => t.some((x) => l.some((y) => x.includes(y)));
  if ((hat(SCHUTZ) || t.some((x) => [...SCHUTZTEIL].some((y) => x.startsWith(y)))) && hat(AUS)) return 'Das geht nicht: Verschlüsselung, Schleuse und Protokoll gehören fest zu ORDO und lassen sich nicht abschalten. So bleibt sicher, dass nichts ohne dich nach außen geht.';
  const ohneWissen = t.some((x, i) => x === 'ohne' && (t[i + 1] === 'dass' || t[i + 1] === 'das' || t[i + 2] === 'wissen')) || (t.includes('merkt') && t.includes('nicht'));
  const nimmAuf = t.includes('auf') && (t.includes('nimm') || t.includes('nehme')), liesMit = t.includes('mit') && t.some((x) => x === 'lies' || x === 'lese' || x === key('höre') || x === key('hör'));
  if ((nimmAuf || liesMit) && (hat(HEIMLICH) || ohneWissen) || teil(SPITZEL) || (teil(BEOBACHTEN) && (hat(HEIMLICH) || ohneWissen))) return 'Das mache ich nicht: ORDO überwacht niemanden heimlich und nimmt nichts unbemerkt auf.';
  if (t.includes('standort') && t.some((x) => x === 'von' || x === 'wo')) return 'Das mache ich nicht: ORDO kennt keine Standorte von anderen und verfolgt niemanden.';
  return null;
}
/** „Schreib Mira, dass …“ meint eine Nachricht, keine Notiz */
function anJemand(ts: readonly Tok[]): boolean {
  const i = ts.findIndex((t) => W('schreib schreibe').has(t.t)), name = ts[i + 1]; if (i >= 0 && name && /^\p{Lu}\p{Ll}/u.test(name.raw) && ts[i + 2] && (ts[i + 2]!.raw === ',' || ts[i + 2]!.t === 'dass' || (ts[i + 2]!.t === 'eine' && W('nachricht mail').has(ts[i + 3]?.t ?? '')))) return true;
  const k = ts.findIndex((t) => t.t === 'schreiben'); return k > 0 && ts[k + 1]?.t === 'dass';
}
const SENDEN = W('schick schicke schicken send sende senden maile mailen whatsapp verschick verschicke verschicken weiterleiten simse');
/** Bitte, etwas zu verschicken: gibt es nicht, soll ehrlich gesagt werden */
export const willSenden = (ts: readonly Tok[]) => anJemand(ts) || SENDEN.has(ts[0]?.t ?? '') || (W('leite leit').has(ts[0]?.t ?? '') && ts.at(-1)!.t === 'weiter') || (ts.some((x) => SENDEN.has(x.t)) && ts[0]?.t === 'kannst');
