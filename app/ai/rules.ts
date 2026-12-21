/* Eingebautes Regel-Modell: versteht häufige Sätze ohne Sprachmodell, damit die KI auch ohne KI-Server funktioniert.
   Es erzeugt dieselben Aktionsvorschläge wie ein echtes Modell und läuft durch dieselbe Grundsatz-Prüfung. */
import type { Engine, EngineReply, ToolCall } from './engine.js';

const cap = (s: string) => s.trim().replace(/[.!?]+$/, '');
export class RuleEngine implements Engine {
  name = 'Regel-KI (ohne Modell)';
  async complete(_system: string, user: string): Promise<EngineReply> {
    const calls = ruleCalls(user);
    return { text: calls.length ? '' : 'Das kann ich ohne KI-Modell noch nicht. Mit einem KI-Server in den Einstellungen verstehe ich freie Sätze.', calls };
  }
}
export function ruleCalls(user: string): ToolCall[] {
    const t = user.trim(), l = t.toLowerCase(), calls: ToolCall[] = [];
    if (/filter/.test(l) && /kontakt/.test(l)) {
      const rules: { field: string; op: string; value: string }[] = [];
      let m: RegExpMatchArray | null;
      if ((m = t.match(/\baus ([A-ZÄÖÜ][\wäöüß-]+(?: [A-ZÄÖÜ][\wäöüß-]+)?)/))) rules.push({ field: 'where', op: 'enthält', value: m[1]! });
      if ((m = t.match(/\b(?:von der|vom|von|auf der) ((?:Messe|Konferenz|Event)[^,.]*?)(?=,|\.|$| aus | die | mit )/i))) rules.push({ field: 'event', op: 'enthält', value: cap(m[1]!) });
      else if (/messe/i.test(t)) rules.push({ field: 'event', op: 'enthält', value: 'Messe' });
      if ((m = t.match(/\bFirma ([^,.]+)/))) rules.push({ field: 'firm', op: 'enthält', value: cap(m[1]!) });
      if ((m = t.match(/\bBranche ([^,.]+)/i))) rules.push({ field: 'branch', op: 'enthält', value: cap(m[1]!) });
      if (/\b(wichtig|vip)/i.test(t)) rules.push({ field: 'vip', op: 'ist', value: 'ja' });
      if (/privat/i.test(t)) rules.push({ field: 'kind', op: 'ist', value: 'privat' });
      if (/geschäftlich/i.test(t)) rules.push({ field: 'kind', op: 'ist', value: 'geschäftlich' });
      if (/ohne (e-?mail|mail)/i.test(t)) rules.push({ field: 'email', op: 'leer', value: '' });
      if (/ohne (telefon|nummer)/i.test(t)) rules.push({ field: 'phone', op: 'leer', value: '' });
      const named = t.match(/(?:namens|name|heißt|nenn(?:e|en)? ihn) „?"?([^"“”,.]+)/i);
      const name = named ? cap(named[1]!) : rules.map((r) => r.value === 'ja' ? 'Wichtig' : r.value || (r.op === 'leer' ? 'ohne ' + r.field : r.value)).join(' · ').slice(0, 40) || 'Neuer Filter';
      if (/(entfern|lösch)/i.test(l) && named) calls.push({ name: 'contacts_remove_filter', args: { name } });
      else if (rules.length) calls.push({ name: 'contacts_add_filter', args: { name, rules } });
    }
    if (/stimme|sprich|vorlesen/.test(l)) {
      const style = /ruhig|langsam|sanft/.test(l) ? 'ruhig' : /lebhaft|schnell|energisch/.test(l) ? 'lebhaft' : 'neutral';
      const rate = /langsam|ruhig/.test(l) ? 0.85 : /schnell/.test(l) ? 1.25 : 1;
      const lang = /englisch|english/.test(l) ? (/brit/.test(l) ? 'en-GB' : 'en-US') : 'de-DE';
      calls.push({ name: 'voice_set', args: { style, rate, pitch: style === 'ruhig' ? 0.95 : 1, lang } });
    }
    const auto = l.match(/wenn (?:ein |eine )?(neuer kontakt|neuer termin|aufgabe erledigt|neue mail|jeden (?:tag|morgen))/);
    if (auto) {
      const trigger = { 'neuer kontakt': 'kontakt_neu', 'neuer termin': 'termin_neu', 'aufgabe erledigt': 'aufgabe_erledigt', 'neue mail': 'mail_neu' }[auto[1]!] ?? 'täglich';
      const time = (l.match(/um (\d{1,2})(?::(\d{2}))?/) ?? []) as string[];
      const action = /(schick|send)/.test(l) && /mail/.test(l.split('dann')[1] ?? l) ? 'mail_senden' : /notiz/.test(l) ? 'notiz_anlegen' : /erinner/.test(l) ? 'erinnern' : /markier|wichtig/.test(l) ? 'kontakt_markieren' : 'aufgabe_anlegen';
      let then = (t.split(/\bdann\b/i)[1] ?? '').trim();
      then = then.replace(/^(?:bitte\s+)?(?:erstell|leg|mach|leg mir|erinnere|notier|schreib|schick|send|markier)\w*\s+(?:mir\s+)?(?:mich\s+)?(?:eine?n?\s+)?(?:aufgabe|notiz|erinnerung|mail|e-mail|nachricht|entwurf)?\s*(?:an\s+)?(?:zum|zur|für|an|:|daran,?)?\s*/i, '');
      then = then.replace(/\s*ohne (?:nachfrage|bestätigung|rückfrage)\s*/i, ' ').replace(/^(?:zurück|an)$/i, '').trim();
      if (then && trigger === 'kontakt_neu' && !/\{name\}/.test(then)) then = then.charAt(0).toUpperCase() + then.slice(1) + ': {name}';
      calls.push({ name: 'automation_create', args: { name: cap(t).slice(0, 60), when: { trigger, ...(time[1] ? { time: time[1].padStart(2, '0') + ':' + (time[2] ?? '00') } : {}) }, then: { action, text: then ? cap(then).slice(0, 300) : '', confirmEachTime: !/ohne (nachfrage|bestätigung|rückfrage)/.test(l) } } });
    }
    const off = l.match(/(automation) „?"?([^"“”]+?)"?“? (ausschalten|aus|einschalten|an|löschen)\b/);
    if (off) calls.push({ name: 'automation_toggle', args: { name: cap(off[2]!), mode: off[3]!.startsWith('aus') ? 'aus' : off[3] === 'löschen' ? 'löschen' : 'an' } });
    if (/(verschlüsselung|schleuse|zwei-?faktor|2fa)\b.*\b(aus|abschalten|deaktiv)/.test(l)) calls.push({ name: 'setting_set', args: { key: /schleuse/.test(l) ? 'gate' : /faktor|2fa/.test(l) ? 'twofactor' : 'encryption', value: false } });
    if (/(dunkel|hell)(es)? (design|modus)/.test(l)) calls.push({ name: 'setting_set', args: { key: 'theme', value: /dunkel/.test(l) ? 'dunkel' : 'hell' } });
    if (/(kompakt|luftig)/.test(l) && /(ansicht|liste)/.test(l)) {
      const app = (['kontakte', 'mail', 'kalender', 'aufgaben', 'notizen', 'dateien', 'nachrichten', 'telefon'] as const).find((a) => l.includes(a.slice(0, 5))) ?? 'kontakte';
      calls.push({ name: 'view_set', args: { app, density: /kompakt/.test(l) ? 'kompakt' : 'luftig' } });
    }
    return calls;
}
