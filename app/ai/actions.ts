/* ORDO KI: alles, was die KI in der App tun darf. Jede Aktion hat ein festes Schema, ändert nur S (den Zustand der App)
   und liefert eine Beschreibung in Alltagssprache. Kein Code wird erzeugt oder ausgeführt: nur geprüfte Einstellungen. */
import { s, type Schema } from './schema.js';

export type State = Record<string, any>;
export interface ActionDef<A> { name: string; title: string; description: string; schema: Schema<A>; apply: (S: State, a: A) => string }

const id = () => Math.random().toString(36).slice(2, 10);
const cfg = (S: State) => (S.cfg ??= {}) as { contactFilters?: any[]; voice?: any; automations?: any[]; views?: Record<string, any> };

/* Felder, nach denen Kontakte gefiltert werden können (aus dem Kontakt-Datenmodell) */
export const CONTACT_FIELDS = ['name', 'firm', 'role', 'branch', 'kind', 'event', 'where', 'email', 'phone', 'tags', 'date', 'last', 'vip'] as const;
const Rule = s.object({ field: s.enum(CONTACT_FIELDS), op: s.enum(['ist', 'enthält', 'nicht', 'vor', 'nach', 'leer', 'nicht_leer'] as const), value: s.string({ max: 200 }).def('') });
type RuleT = { field: typeof CONTACT_FIELDS[number]; op: string; value: string };

export const TRIGGERS = ['kontakt_neu', 'termin_neu', 'aufgabe_erledigt', 'täglich', 'mail_neu'] as const;
export const ACTIONS = ['aufgabe_anlegen', 'notiz_anlegen', 'erinnern', 'kontakt_markieren', 'mail_entwurf', 'mail_senden', 'nachricht_senden', 'teilen'] as const;
/* Aktionen, die etwas nach außen schicken: laufen IMMER über die Schleuse */
export const OUTWARD = new Set<string>(['mail_senden', 'nachricht_senden', 'teilen']);

export const actions = {
  contacts_add_filter: {
    name: 'contacts_add_filter', title: 'Kontakt-Filter anlegen',
    description: 'Neuen gespeicherten Filter in der Kontakte-App anlegen. Regeln werden mit UND verknüpft.',
    schema: s.object({ name: s.string({ trim: true, min: 1, max: 40 }), rules: s.array(Rule, { min: 1, max: 6 }) }),
    apply: (S, a) => { const l = (cfg(S).contactFilters ??= []); l.push({ id: id(), name: a.name, rules: a.rules }); return `Filter „${a.name}“ in den Kontakten angelegt.`; },
  } as ActionDef<{ name: string; rules: RuleT[] }>,
  contacts_remove_filter: {
    name: 'contacts_remove_filter', title: 'Kontakt-Filter entfernen', description: 'Gespeicherten Kontakt-Filter entfernen (nach Name).',
    schema: s.object({ name: s.string({ min: 1, max: 40 }) }),
    apply: (S, a) => { const c = cfg(S); const n = (c.contactFilters ?? []).length; c.contactFilters = (c.contactFilters ?? []).filter((f) => f.name.toLowerCase() !== a.name.toLowerCase()); return n === c.contactFilters.length ? `Keinen Filter „${a.name}“ gefunden.` : `Filter „${a.name}“ entfernt.`; },
  } as ActionDef<{ name: string }>,
  voice_set: {
    name: 'voice_set', title: 'Stimme ändern', description: 'Stimme der Sprachausgabe ändern: Stimmlage, Tempo, Sprache.',
    schema: s.object({ style: s.enum(['ruhig', 'neutral', 'lebhaft'] as const).def('neutral'), rate: s.number({ min: 0.6, max: 1.6 }).def(1), pitch: s.number({ min: 0.5, max: 1.5 }).def(1), lang: s.enum(['de-DE', 'en-US', 'en-GB'] as const).def('de-DE') }),
    apply: (S, a) => { cfg(S).voice = a; return `Stimme: ${a.style}, Tempo ${a.rate.toFixed(2).replace('.', ',')}, ${a.lang}.`; },
  } as ActionDef<{ style: string; rate: number; pitch: number; lang: string }>,
  automation_create: {
    name: 'automation_create', title: 'Automation anlegen', description: 'Automation: WENN Auslöser, DANN Aktion. Aktionen nach außen laufen immer über die Schleuse.',
    schema: s.object({
      name: s.string({ trim: true, min: 1, max: 60 }),
      when: s.object({ trigger: s.enum(TRIGGERS), time: s.string({ re: /^([01]\d|2[0-3]):[0-5]\d$/ }).opt(), filter: s.string({ max: 80 }).opt() }),
      then: s.object({ action: s.enum(ACTIONS), text: s.string({ max: 300 }).def(''), to: s.string({ max: 120 }).opt(), confirmEachTime: s.boolean().def(true) }),
    }),
    apply: (S, a) => { (cfg(S).automations ??= []).push({ id: id(), on: true, ...a }); return `Automation „${a.name}“ angelegt.`; },
  } as ActionDef<{ name: string; when: { trigger: string; time?: string; filter?: string }; then: { action: string; text: string; to?: string; confirmEachTime: boolean } }>,
  automation_toggle: {
    name: 'automation_toggle', title: 'Automation an/aus', description: 'Automation (nach Name) ein- oder ausschalten oder löschen.',
    schema: s.object({ name: s.string({ min: 1, max: 60 }), mode: s.enum(['an', 'aus', 'löschen'] as const) }),
    apply: (S, a) => {
      const c = cfg(S), l = c.automations ?? [], f = l.find((x) => x.name.toLowerCase() === a.name.toLowerCase());
      if (!f) return `Keine Automation „${a.name}“ gefunden.`;
      if (a.mode === 'löschen') c.automations = l.filter((x) => x !== f); else f.on = a.mode === 'an';
      return `Automation „${f.name}“ ${a.mode === 'löschen' ? 'gelöscht' : a.mode === 'an' ? 'eingeschaltet' : 'ausgeschaltet'}.`;
    },
  } as ActionDef<{ name: string; mode: 'an' | 'aus' | 'löschen' }>,
  view_set: {
    name: 'view_set', title: 'Ansicht anpassen', description: 'Ansicht einer App anpassen: Sortierung, Spalten, Gruppierung, Dichte.',
    schema: s.object({ app: s.enum(['kontakte', 'mail', 'kalender', 'aufgaben', 'notizen', 'dateien', 'nachrichten', 'telefon'] as const), sort: s.string({ max: 30 }).opt(), group: s.string({ max: 30 }).opt(), density: s.enum(['kompakt', 'normal', 'luftig'] as const).opt() }),
    apply: (S, a) => { const v = (cfg(S).views ??= {}); v[a.app] = { ...(v[a.app] ?? {}), ...a }; return `Ansicht „${a.app}“ angepasst.`; },
  } as ActionDef<{ app: string; sort?: string; group?: string; density?: string }>,
  setting_set: {
    name: 'setting_set', title: 'Einstellung ändern', description: 'Allgemeine Einstellung ändern (Design, Start-Ansicht, Tagesbrief, Sicherheit).',
    schema: s.object({ key: s.enum(['theme', 'brief', 'start', 'gate', 'encryption', 'twofactor', 'telemetry', 'sharing_default'] as const), value: s.union(s.string({ max: 40 }), s.boolean()) }),
    apply: (S, a) => { (S.settings ??= {})[a.key] = a.value; return `Einstellung ${a.key} = ${String(a.value)}.`; },
  } as ActionDef<{ key: string; value: string | boolean }>,
};
export type ActionName = keyof typeof actions;
export const actionList = Object.values(actions) as ActionDef<any>[];
