import { OrdoError } from '../../../client/src/client.js';
import { WrongPassword } from '../core/vault.js';
import { h } from './dom.js';
/** Passwortfeld mit „Zeigen“ */
export function passwordField(label: string, auto: string): { el: HTMLElement; input: HTMLInputElement } {
  const input = h('input', { type: 'password', autocomplete: auto, required: true, maxlength: 200, autocapitalize: 'off', spellcheck: 'false' });
  const see = h('button', { type: 'button', class: 'zeigen', 'aria-pressed': 'false', 'aria-label': 'Passwort zeigen', onclick: () => { const on = input.type === 'password'; input.type = on ? 'text' : 'password'; see.textContent = on ? 'Verbergen' : 'Zeigen'; see.setAttribute('aria-pressed', String(on)); input.focus(); } }, 'Zeigen');
  return { el: h('div', { class: 'eingabe' }, h('label', {}, label, input), see), input };
}
/** Jeder Fehler sagt, was los ist und was hilft */
export function passwordWords(e: unknown): string {
  if (e instanceof WrongPassword) return 'Das Passwort stimmt nicht.';
  const code = e instanceof OrdoError ? e.code : e instanceof Error ? e.message : '';
  const known: Record<string, string> = { ungleich: 'Die beiden Passwörter sind nicht gleich.', name: 'Wie heißt du? Der Name fehlt noch.', password_too_short: 'Nimm mindestens 10 Zeichen.', password_too_easy: 'Das ist leicht zu erraten. Drei oder vier zufällige Wörter hintereinander sind gut.', wrong_login: 'E-Mail oder Passwort stimmt nicht.', email_taken: 'Für diese E-Mail gibt es schon ein Konto. Melde dich an.', wrong_recovery: 'E-Mail oder Wiederherstellungsschlüssel stimmt nicht.', bad_request: 'Bitte prüfe die E-Mail-Adresse.', weak_kdf: 'Dieser Server verlangt eine zu schwache Verschlüsselung. Die Anmeldung wurde abgebrochen.', server_key_mismatch: 'Der Server hat einen fremden Schlüssel geliefert. Die Anmeldung wurde zu deinem Schutz abgebrochen.' };
  if (known[code]) return known[code]!;
  if (e instanceof OrdoError && e.status === 429) return `Zu viele Versuche. Warte ${e.retryAfter && e.retryAfter < 90 ? 'eine Minute' : 'ein paar Minuten'} und versuch es noch einmal.`;
  if (e instanceof TypeError) return 'Der Server ist gerade nicht erreichbar. Prüfe die Verbindung und versuch es noch einmal.';
  if (/Wiederherstellungsschlüssel|Zeichen im Schlüssel/.test(code)) return 'Der Schlüssel ist nicht vollständig. Er hat 13 Gruppen mit je 4 Zeichen.';
  if (e instanceof DOMException && /Quota/.test(e.name)) return 'Auf diesem Gerät ist kein Speicherplatz mehr frei.';
  return 'Das hat nicht geklappt. Versuch es noch einmal.';
}
