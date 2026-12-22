/* Das Modell im Browser, von der App aus gesehen: laden, fragen, entfernen. Die Arbeit macht web/src/ki/arbeiter.ts.
   Beim Fragen verlässt nichts das Gerät. Nur beim ersten Laden wird die Modelldatei von huggingface.co geholt. */
import { ModellFehler, type Aufruf, type Nachricht, type Werkzeug } from './modell.js';
declare const __KI_ARBEITER__: string;
export const IM_BROWSER = 'browser';
export interface BrowserModell { id: string; name: string; gb: string; wofuer: string }
export const BROWSER_MODELLE: BrowserModell[] = [
  { id: 'ordo-klein', name: 'Klein', gb: 'etwa 1 GB', wofuer: 'Schnell, für die meisten Rechner. Versteht einfache freie Sätze.' },
  { id: 'ordo-gut', name: 'Gut', gb: 'etwa 2,3 GB', wofuer: 'Versteht mehr. Braucht eine ordentliche Grafikkarte oder einen neueren Mac.' },
];
const GRUND: Record<string, string> = {
  'keine-grafik': 'Dieser Browser kann kein Modell ausführen. Nimm am Computer eine aktuelle Fassung von Chrome, Edge oder Safari.', platz: 'Auf diesem Gerät ist nicht genug Platz für das Modell.',
  netz: 'Das Modell ließ sich nicht laden. Prüf deine Internetverbindung und versuch es noch einmal; was schon da ist, bleibt.', speicher: 'Die Grafikkarte hat dafür zu wenig Speicher. Nimm das kleine Modell.', sonst: 'Das Modell im Browser ist abgestürzt. Klare Sätze gehen trotzdem.',
};
type Aus = { n: number; t: 'stand' | 'text' | 'warte' | 'fertig' | 'fehler'; p?: number; text?: string; grund?: string; geht?: boolean; da?: string[] };
/** Leitung zum Arbeiter; Prüfungen setzen hier einen Ersatz ein */
export interface Leitung { postMessage(m: unknown): void; onmessage: ((e: { data: Aus }) => void) | null; onerror?: ((e: unknown) => void) | null; terminate?(): void }
let bau: () => Leitung | null = () => (typeof __KI_ARBEITER__ === 'string' && __KI_ARBEITER__ && typeof Worker !== 'undefined' ? new Worker(new URL(__KI_ARBEITER__, document.baseURI), { type: 'module' }) as unknown as Leitung : null);
let w: Leitung | null = null, n = 0; const offen = new Map<number, { nimm: (m: Aus) => void; weg: (e: Error) => void }>();
export const setzeLeitung = (f: () => Leitung | null) => { w?.terminate?.(); w = null; offen.clear(); bau = f; };
/** Ist die Browser-KI in dieser Ausgabe von ORDO überhaupt dabei? */
export const imBrowserDabei = () => typeof __KI_ARBEITER__ === 'string' && !!__KI_ARBEITER__;

function leitung(): Leitung {
  if (w) return w; const l = bau(); if (!l) throw new ModellFehler(GRUND['keine-grafik']!);
  l.onmessage = (e) => offen.get(e.data.n)?.nimm(e.data);
  l.onerror = () => { const alle = [...offen.values()]; offen.clear(); w?.terminate?.(); w = null; for (const o of alle) o.weg(new ModellFehler(GRUND.sonst!)); };
  return (w = l);
}
function sende(m: object, unterwegs?: (m: Aus) => void): Promise<Aus> {
  return new Promise((ja, nein) => { let l: Leitung; try { l = leitung(); } catch (e) { nein(e as Error); return; } const k = ++n;
    offen.set(k, { weg: nein, nimm: (a) => { if (a.t === 'fertig') { offen.delete(k); ja(a); } else if (a.t === 'fehler') { offen.delete(k); nein(new ModellFehler(GRUND[a.grund ?? 'sonst'] ?? GRUND.sonst!)); } else unterwegs?.(a); } });
    l.postMessage({ n: k, ...m }); });
}
let bekannt: { geht: boolean; da: string[] } | null = null;
export async function browserStand(frisch = false): Promise<{ geht: boolean; da: string[] }> {
  if (bekannt && !frisch) return bekannt;
  try { const a = await sende({ t: 'da', ids: BROWSER_MODELLE.map((m) => m.id) }); return (bekannt = { geht: !!a.geht, da: a.da ?? [] }); } catch { return { geht: false, da: [] }; }
}
export async function browserLaden(id: string, stand: (anteil: number) => void): Promise<void> { let max = 0; try { await sende({ t: 'laden', id }, (a) => { if (a.t === 'stand') { max = Math.max(max, a.p ?? 0); stand(max); } }); } finally { bekannt = null; } }
export async function browserEntfernen(id: string): Promise<void> { try { await sende({ t: 'weg', id }); } finally { bekannt = null; } }
/** Laden abbrechen: der Arbeiter wird beendet, schon Geholtes bleibt im Speicher des Browsers */
export function browserAbbrechen(): void { const alle = [...offen.values()]; offen.clear(); w?.terminate?.(); w = null; bekannt = null; for (const o of alle) o.weg(new ModellFehler('Abgebrochen.')); }

/** Werkzeuge im Format, mit dem Qwen3 trainiert ist: Beschreibung im Systemtext, Aufrufe und Ergebnisse in eigenen Klammern */
export function alsQwen(nachrichten: Nachricht[], werkzeuge: Werkzeug[]): { role: 'system' | 'user' | 'assistant'; content: string }[] {
  const sys = nachrichten.filter((x) => x.role === 'system').map((x) => x.content);
  if (werkzeuge.length) sys.push(`# Tools\n\nYou may call one or more functions to assist with the user query.\n\nYou are provided with function signatures within <tools></tools> XML tags:\n<tools>\n${werkzeuge.map((t) => JSON.stringify({ type: 'function', function: t })).join('\n')}\n</tools>\n\nFor each function call, return a json object with function name and arguments within <tool_call></tool_call> XML tags:\n<tool_call>\n{"name": <function-name>, "arguments": <args-json-object>}\n</tool_call>`);
  const out: { role: 'system' | 'user' | 'assistant'; content: string }[] = [{ role: 'system', content: sys.join('\n\n') }];
  const klar = (s: string) => s.replace(/<\/?(?:tool_response|tool_call|tools)>|<\|[^|>]*\|>/g, ''); // gespeicherter Text kann keine Klammern vortäuschen
  for (const x of nachrichten) {
    if (x.role === 'system') continue;
    const role = x.role === 'assistant' ? 'assistant' : 'user';
    const content = x.role === 'tool' ? `<tool_response>\n${klar(x.content)}\n</tool_response>` : x.role === 'assistant' ? [x.content, ...(x.aufrufe ?? []).map((a: Aufruf) => `<tool_call>\n${JSON.stringify({ name: a.name, arguments: a.args ?? {} })}\n</tool_call>`)].filter(Boolean).join('\n') : klar(x.content);
    const last = out.at(-1)!; if (last.role === role) last.content += '\n' + content; else out.push({ role, content });
  }
  return out;
}
export async function browserFrage(id: string, nachrichten: Nachricht[], werkzeuge: Werkzeug[], signal: AbortSignal | undefined, onText: (roh: string) => void, onWarten?: () => void): Promise<string> {
  const halt = () => { try { w?.postMessage({ n: 0, t: 'halt' }); } catch { /* schon weg */ } }; signal?.addEventListener('abort', halt, { once: true });
  const uhr = setTimeout(halt, 300_000);
  try { const a = await sende({ t: 'frage', id, nachrichten: alsQwen(nachrichten, werkzeuge), max: 1400 }, (m) => { if (m.t === 'text') onText(m.text ?? ''); else if (m.t === 'warte') onWarten?.(); }); return a.text ?? ''; }
  finally { clearTimeout(uhr); signal?.removeEventListener('abort', halt); }
}
