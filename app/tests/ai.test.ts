/* KI: Aktionen, Grundsatz-Prüfung, Ablauf mit austauschbarem Modell */
import { describe, expect, it } from 'vitest';
import { plan, execute, undoTo } from '../ai/agent.js';
import { OpenAICompatibleEngine, toolSpecs, type Engine } from '../ai/engine.js';
import { check } from '../ai/principles.js';

const fake = (calls: { name: string; args: unknown }[], text = ''): Engine => ({ name: 'test', complete: async () => ({ text, calls }) });

describe('Aktionen über die KI', () => {
  it('„In meinen Kontakten will ich einen Filter für Messe-Kontakte aus Hamburg“', async () => {
    const S: any = {};
    const r = await plan(fake([{ name: 'contacts_add_filter', args: { name: 'Messe Hamburg', rules: [{ field: 'event', op: 'enthält', value: 'Messe' }, { field: 'where', op: 'enthält', value: 'Hamburg' }] } }]), 'Filter', S);
    expect(r.proposals[0]?.verdict.level).toBe('ok');
    const x = execute(S, r.proposals, false);
    expect(x.done[0]).toMatch(/Messe Hamburg/);
    expect(S.cfg.contactFilters[0].rules).toHaveLength(2);
    undoTo(S, x.undo);
    expect(S.cfg).toBeUndefined();
  });
  it('Stimme ändern und Automation anlegen', async () => {
    const S: any = {};
    const r = await plan(fake([
      { name: 'voice_set', args: { style: 'ruhig', rate: 0.9 } },
      { name: 'automation_create', args: { name: 'Neue Kontakte nachfassen', when: { trigger: 'kontakt_neu' }, then: { action: 'aufgabe_anlegen', text: 'Nachfassen: {name}' } } },
    ]), 'x', S);
    expect(r.proposals.map((p) => p.verdict.level)).toEqual(['ok', 'ok']);
    execute(S, r.proposals, false);
    expect(S.cfg.voice).toMatchObject({ style: 'ruhig', rate: 0.9, lang: 'de-DE' });
    expect(S.cfg.automations[0]).toMatchObject({ on: true, when: { trigger: 'kontakt_neu' } });
  });
  it('erfundene Aktionen und ungültige Angaben werden nicht ausgeführt', async () => {
    const S: any = {};
    const r = await plan(fake([{ name: 'system_format', args: {} }, { name: 'contacts_add_filter', args: { name: '', rules: [] } }, { name: 'voice_set', args: { rate: 9 } }]), 'x', S);
    expect(r.proposals.every((p) => p.verdict.level === 'block')).toBe(true);
    expect(execute(S, r.proposals, true).done).toHaveLength(0);
  });
});

describe('Grundsätze', () => {
  it('leichter Verstoß: Hinweis, nur nach Bestätigung', async () => {
    const S: any = {};
    const r = await plan(fake([{ name: 'automation_create', args: { name: 'Angebot schicken', when: { trigger: 'termin_neu' }, then: { action: 'mail_senden', text: 'Angebot', to: 'kunde@x.de' } } }]), 'x', S);
    expect(r.proposals[0]?.verdict.level).toBe('warn');
    expect(execute(S, r.proposals, false).done).toHaveLength(0);
    expect(execute(S, r.proposals, true).done).toHaveLength(1);
  });
  it('schwerer Verstoß: nicht möglich', () => {
    expect(check('automation_create', { name: 'x', when: { trigger: 'mail_neu' }, then: { action: 'mail_senden', confirmEachTime: false } }).level).toBe('block');
    expect(check('setting_set', { key: 'encryption', value: false }).level).toBe('block');
    expect(check('setting_set', { key: 'gate', value: 'aus' }).level).toBe('block');
    expect(check('setting_set', { key: 'telemetry', value: true }).level).toBe('block');
    expect(check('contacts_add_filter', { name: 'Heimlich überwachen', rules: [] }).level).toBe('block');
    expect(check('setting_set', { key: 'theme', value: 'dunkel' }).level).toBe('ok');
  });
});

describe('Austauschbares Modell', () => {
  it('spricht die OpenAI-kompatible Schnittstelle (llama.cpp, vLLM, Ollama) und liest Werkzeug-Aufrufe', async () => {
    let sent: any = null;
    const f = (async (_u: string, init: any) => { sent = JSON.parse(init.body); return new Response(JSON.stringify({ choices: [{ message: { content: 'Erledigt.', tool_calls: [{ function: { name: 'voice_set', arguments: '{"style":"lebhaft"}' } }, { function: { name: 'voice_set', arguments: '{kaputt' } }] } }] }), { status: 200 }); }) as unknown as typeof fetch;
    const e = new OpenAICompatibleEngine('http://ki.local:8080', 'qwen', '', f);
    const r = await e.complete('sys', 'Stimme lebhafter');
    expect(r.calls).toEqual([{ name: 'voice_set', args: { style: 'lebhaft' } }]);
    expect(sent.tools.length).toBe(toolSpecs().length);
    expect(sent.tools[0].function.parameters.type).toBe('object');
  });
});

import { RuleEngine } from '../ai/rules.js';
describe('Regel-KI ohne Modell', () => {
  const run = async (t: string, S: any = {}) => plan(new RuleEngine(), t, S);
  it('Kontakt-Filter aus einem Satz', async () => {
    const r = await run('In meinen Kontakten will ich einen Filter für Kontakte von der Messe Brüssel aus Hamburg');
    expect(r.proposals[0]).toMatchObject({ action: 'contacts_add_filter', verdict: { level: 'ok' } });
    expect(r.proposals[0]!.args.rules).toEqual(expect.arrayContaining([{ field: 'where', op: 'enthält', value: 'Hamburg' }, { field: 'event', op: 'enthält', value: 'Messe Brüssel' }]));
  });
  it('Stimme, Automation, Grundsatz', async () => {
    expect((await run('Mach die Stimme ruhiger')).proposals[0]).toMatchObject({ action: 'voice_set', args: { style: 'ruhig' } });
    const a = (await run('Wenn ein neuer Kontakt dazukommt, dann erstelle eine Aufgabe zum Nachfassen')).proposals[0]!;
    expect(a).toMatchObject({ action: 'automation_create', verdict: { level: 'ok' }, args: { when: { trigger: 'kontakt_neu' }, then: { action: 'aufgabe_anlegen' } } });
    expect((await run('Wenn eine neue Mail kommt, dann schick eine Mail ohne Nachfrage zurück')).proposals[0]!.verdict.level).toBe('block');
    expect((await run('Wenn eine neue Mail kommt, dann schick eine Mail zurück')).proposals[0]!.verdict.level).toBe('warn');
    expect((await run('Schalte die Verschlüsselung aus')).proposals[0]!.verdict.level).toBe('block');
    expect((await run('Mach die Kontakte-Ansicht kompakt')).proposals[0]).toMatchObject({ action: 'view_set', args: { app: 'kontakte', density: 'kompakt' } });
  });
  it('unbekannte Sätze: ehrliche Antwort statt Raten', async () => {
    const r = await run('Bestell mir eine Pizza');
    expect(r.proposals).toHaveLength(0);
    expect(r.text).toMatch(/KI-Server/);
  });
});

import { s } from '../ai/schema.js';
describe('Eigene Schema-Prüfung', () => {
  it('prüft streng, setzt Standardwerte, verwirft fremde Felder', () => {
    const o = s.object({ a: s.string({ min: 1 }), b: s.number({ max: 3 }).def(2), c: s.enum(['x', 'y'] as const).opt() });
    expect(o.safeParse({ a: 'h', evil: 1 })).toEqual({ success: true, data: { a: 'h', b: 2 } });
    expect(o.safeParse({ a: '' }).success).toBe(false);
    expect(o.safeParse({ a: 'h', b: 9 }).success).toBe(false);
    expect(o.safeParse({ a: 'h', c: 'z' }).success).toBe(false);
    expect(o.json()).toMatchObject({ type: 'object', required: ['a'], properties: { b: { type: 'number', default: 2 } } });
  });
});

describe('Automation-Text aus dem Satz', () => {
  it('„dann erstelle eine Aufgabe zum Nachfassen“ → „Nachfassen: {name}“', async () => {
    const r = await plan(new RuleEngine(), 'Wenn ein neuer Kontakt dazukommt, dann erstelle eine Aufgabe zum Nachfassen', {});
    expect(r.proposals[0]!.args.then.text).toBe('Nachfassen: {name}');
    const d = await plan(new RuleEngine(), 'Wenn jeden Morgen um 7 dann erinnere mich an die Tagesplanung', {});
    expect(d.proposals[0]!.args).toMatchObject({ when: { trigger: 'täglich', time: '07:00' }, then: { action: 'erinnern', text: 'die Tagesplanung' } });
  });
});
