/* ORDO KI: austauschbares Modell („Kopf“). Jedes Modell, das die verbreitete OpenAI-kompatible Schnittstelle spricht,
   funktioniert: z. B. llama.cpp-Server, vLLM oder Ollama auf eurem eigenen Server, oder ein Modell im Browser.
   ORDO hängt dadurch von keinem Anbieter ab. Ohne Modell arbeitet die eingebaute Regel-KI. */
import { actionList } from './actions.js';

export interface ToolCall { name: string; args: unknown }
export interface EngineReply { text: string; calls: ToolCall[] }
export interface Engine { name: string; complete(system: string, user: string, history?: { role: 'user' | 'assistant'; content: string }[]): Promise<EngineReply> }

/* JSON-Schema der Aktionen für Modelle mit Werkzeug-Aufrufen */
export function toolSpecs() {
  return actionList.map((a) => ({ type: 'function', function: { name: a.name, description: a.title + '. ' + a.description, parameters: a.schema.json() } }));
}

export class OpenAICompatibleEngine implements Engine {
  name: string;
  constructor(private url: string, private model: string, private key = '', private fetchImpl: typeof fetch = fetch) { this.name = model; }
  async complete(system: string, user: string, history: { role: 'user' | 'assistant'; content: string }[] = []): Promise<EngineReply> {
    const res = await this.fetchImpl(this.url.replace(/\/$/, '') + '/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(this.key ? { authorization: 'Bearer ' + this.key } : {}) },
      body: JSON.stringify({ model: this.model, temperature: 0.1, messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: user }], tools: toolSpecs(), tool_choice: 'auto' }),
    });
    if (!res.ok) throw new Error('KI-Server antwortet nicht (' + res.status + ')');
    const j = await res.json() as { choices?: { message?: { content?: string | null; tool_calls?: { function: { name: string; arguments: string } }[] } }[] };
    const m = j.choices?.[0]?.message ?? {};
    const calls: ToolCall[] = [];
    for (const t of m.tool_calls ?? []) { try { calls.push({ name: t.function.name, args: JSON.parse(t.function.arguments || '{}') }); } catch { /* kaputter Aufruf wird verworfen */ } }
    return { text: m.content ?? '', calls };
  }
}

export const SYSTEM_PROMPT = `Du bist die KI in ORDO, einer minimalistischen Arbeitsplattform. Du änderst die App ausschließlich über die bereitgestellten Werkzeuge.
Antworte kurz auf Deutsch. Erfinde keine Werkzeuge und keine Felder. Wenn etwas nicht geht, sag es in einem Satz.
Grundsätze, die du immer einhältst: nichts verlässt das Konto ohne Bestätigung in der Schleuse; Verschlüsselung und Schutz bleiben an; keine heimliche Überwachung; minimalistisch; nichts still löschen.`;
