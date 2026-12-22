/* Verbindung zu einem Modell auf DIESEM Rechner: Ollama (eigene Schnittstelle) oder jeder Dienst mit OpenAI-Schnittstelle (LM Studio, llama.cpp).
   Einzige Stelle in app/ai, die etwas über das Netz tut. Kein Schlüssel, keine Cookies, keine Weiterleitungen, keine Cloud-Modelle. */
import { browserFrage, browserStand, IM_BROWSER } from './browser.js';
export const STANDARD_ADRESSE = 'http://127.0.0.1:11434';
/** Zeitgrenzen in Millisekunden (Prüfungen dürfen sie verkürzen) */
export const GRENZEN = { erreichbar: 3000, hinweis: 3000, erstesWort: 180_000, stille: 45_000, gesamt: 300_000, zeichen: 60_000 };

const HIER = new Set(['127.0.0.1', 'localhost', '[::1]']);
/** Saubere Basisadresse oder null. Vergleicht den fertig zerlegten Rechnernamen, nie den Text der Adresse. */
export function pruefeAdresse(roh: string): string | null {
  if (roh === IM_BROWSER) return IM_BROWSER;
  if (typeof roh !== 'string' || roh.length > 200 || /[\s\\\u0000-\u001f]/.test(roh.trim())) return null;
  let u: URL; try { u = new URL(roh.trim()); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password || roh.includes('@') || u.search || u.hash) return null;
  if (!HIER.has(u.hostname)) return null;
  if (!/^\/?(?:v1\/?)?$/.test(u.pathname)) return null;
  return u.origin;
}
/** Ollama kann Modelle in der Cloud wie lokale anbieten. Die zählen hier nicht: Der Text würde den Rechner verlassen. */
export function istCloud(m: { name?: unknown; model?: unknown; remote_host?: unknown; remote_model?: unknown }): boolean { return !!m.remote_host || !!m.remote_model || [m.name, m.model].some((n) => typeof n === 'string' && /[:\-]cloud$/i.test(n)); }

const fest: RequestInit = { redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' };
export interface Vorhanden { erreicht: boolean; art: 'ollama' | 'openai' | 'browser'; namen: string[] }
export async function modelle(adresse: string, signal?: AbortSignal): Promise<Vorhanden> {
  if (adresse === IM_BROWSER) { const b = await browserStand(); return { erreicht: b.geht, art: 'browser', namen: b.da }; }
  const hol = async (pfad: string): Promise<Record<string, unknown> | null> => { try { const s = AbortSignal.timeout(GRENZEN.erreichbar), r = await fetch(adresse + pfad, { ...fest, signal: signal ? AbortSignal.any([s, signal]) : s }); if (!r.ok) return null; const j: unknown = await r.json(); return j && typeof j === 'object' ? j as Record<string, unknown> : null; } catch { return null; } };
  type M = { name?: unknown; model?: unknown; id?: unknown; remote_host?: unknown };
  const liste = (x: unknown): M[] => (Array.isArray(x) ? x.filter((m): m is M => !!m && typeof m === 'object') : []);
  const o = await hol('/api/tags'); if (o && Array.isArray(o.models)) return { erreicht: true, art: 'ollama', namen: liste(o.models).filter((m) => !istCloud(m)).map((m) => m.name ?? m.model).filter((n): n is string => typeof n === 'string') };
  const v = await hol('/v1/models'); if (v && Array.isArray(v.data)) return { erreicht: true, art: 'openai', namen: liste(v.data).map((m) => m.id).filter((n): n is string => typeof n === 'string' && !istCloud({ name: n })) };
  return { erreicht: false, art: 'ollama', namen: [] };
}

export interface Aufruf { name: string; args: unknown; roh?: string }
export interface Nachricht { role: 'system' | 'user' | 'assistant' | 'tool'; content: string; aufrufe?: Aufruf[]; name?: string }
export interface Werkzeug { name: string; description: string; parameters: Record<string, unknown> }
export class ModellFehler extends Error { constructor(public grund: string) { super(grund); } }

/** Eine Runde. onText bekommt jeweils den bisher sichtbaren Text. */
export async function runde(adresse: string, art: Vorhanden['art'], model: string, nachrichten: Nachricht[], werkzeuge: Werkzeug[], signal: AbortSignal | undefined, onText?: (t: string) => void, onWarten?: () => void): Promise<{ text: string; aufrufe: Aufruf[] }> {
  if (art === 'browser') {
    const roh = await browserFrage(model, nachrichten, werkzeuge, signal, (t) => { const s = sichtbar(t); if (s) onText?.(s); }, onWarten), klar = ohneDenken(roh);
    return { text: klar, aufrufe: aufrufeImText(klar, werkzeuge.map((w) => w.name)) };
  }
  const stopp = new AbortController(); let warum = '', uhr: ReturnType<typeof setTimeout> | undefined;
  const wache = (ms: number, g: string) => { clearTimeout(uhr); uhr = setTimeout(() => { warum = g; stopp.abort(); }, ms); };
  const ende = setTimeout(() => { warum = 'Das Modell hat zu lange gebraucht.'; stopp.abort(); }, GRENZEN.gesamt), hinweis = setTimeout(() => onWarten?.(), GRENZEN.hinweis), ab = () => stopp.abort();
  signal?.addEventListener('abort', ab, { once: true }); if (signal?.aborted) stopp.abort();
  wache(GRENZEN.erstesWort, 'Das Modell hat nicht rechtzeitig geantwortet.');
  const tools = werkzeuge.map((w) => ({ type: 'function', function: w }));
  const msgs = nachrichten.map((n) => art === 'ollama'
    ? { role: n.role, content: n.content, ...(n.name ? { tool_name: n.name } : {}), ...(n.aufrufe?.length ? { tool_calls: n.aufrufe.map((a) => ({ function: { name: a.name, arguments: a.args && typeof a.args === 'object' ? a.args : {} } })) } : {}) }
    : { role: n.role, content: n.content, ...(n.role === 'tool' ? { tool_call_id: n.name } : {}), ...(n.aufrufe?.length ? { tool_calls: n.aufrufe.map((a, i) => ({ id: `${a.name}#${i}`, type: 'function', function: { name: a.name, arguments: JSON.stringify(a.args ?? {}) } })) } : {}) });
  const body = art === 'ollama'
    ? { model, messages: msgs, ...(tools.length ? { tools } : {}), stream: true, think: false, keep_alive: '30m', options: { temperature: 0, num_ctx: 8192, num_predict: 900 } }
    : { model, messages: msgs, ...(tools.length ? { tools } : {}), stream: true, temperature: 0, max_tokens: 900 };
  let text = ''; const teile = new Map<number, { name: string; args: string }>(), aufrufe: Aufruf[] = [];
  const nimm = (j: Record<string, unknown>) => {
    if (typeof j.error === 'string' || (j.error && typeof j.error === 'object')) throw new ModellFehler('Das Modell meldet einen Fehler.');
    const msg = (art === 'ollama' ? j.message : ((j.choices as { delta?: unknown; message?: unknown }[] | undefined)?.[0]?.delta ?? (j.choices as { message?: unknown }[] | undefined)?.[0]?.message)) as { content?: unknown; tool_calls?: unknown } | undefined;
    if (!msg) return;
    if (typeof msg.content === 'string' && msg.content) { clearTimeout(hinweis); text += msg.content; if (text.length > GRENZEN.zeichen) throw new ModellFehler('Das Modell hat sich verrannt und wurde gestoppt.'); const s = sichtbar(text); if (s) onText?.(s); }
    if (Array.isArray(msg.tool_calls)) for (const [i, c] of (msg.tool_calls as { index?: number; function?: { name?: unknown; arguments?: unknown } }[]).entries()) {
      const f = c?.function; if (!f) continue;
      if (f.arguments && typeof f.arguments === 'object') { aufrufe.push({ name: String(f.name ?? ''), args: f.arguments }); continue; }
      const k = art === 'ollama' ? teile.size : c.index ?? i, t = teile.get(k) ?? { name: '', args: '' }; if (typeof f.name === 'string' && !t.name) t.name = f.name; if (typeof f.arguments === 'string') t.args += f.arguments; teile.set(k, t);
    }
  };
  try {
    let r = await fetch(adresse + (art === 'ollama' ? '/api/chat' : '/v1/chat/completions'), { ...fest, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: stopp.signal });
    if (r.status === 400 && art === 'ollama') { const { think: _t, ...ohne } = body as Record<string, unknown>; r = await fetch(adresse + '/api/chat', { ...fest, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ohne), signal: stopp.signal }); }
    if (!r.ok) throw new ModellFehler(r.status === 404 ? 'Das Modell ist auf diesem Rechner nicht vorhanden.' : r.status === 403 ? 'Ollama lässt diese Seite nicht zu. Wie du das änderst, steht in der Anleitung zur KI.' : r.status === 400 ? 'Dieses Modell kann nicht mit ORDO arbeiten. Nimm bitte eines, das Werkzeuge unterstützt.' : 'Das Modell auf diesem Rechner meldet einen Fehler.');
    if (!r.body) throw new ModellFehler('Das Modell hat nichts geantwortet.');
    const lies = r.body.getReader(), dec = new TextDecoder(); let rest = '';
    const zeile = (z: string) => { const s = z.trim().replace(/^data:\s*/, ''); if (!s || s === '[DONE]' || s[0] !== '{') return; let j: unknown; try { j = JSON.parse(s); } catch { return; } nimm(j as Record<string, unknown>); };
    for (;;) { const { done, value } = await lies.read(); if (done) break; wache(GRENZEN.stille, 'Das Modell ist mitten in der Antwort stehen geblieben.'); rest += dec.decode(value, { stream: true }); if (rest.length > 2_000_000) throw new ModellFehler('Das Modell hat sich verrannt und wurde gestoppt.'); const zs = rest.split('\n'); rest = zs.pop()!; zs.forEach(zeile); }
    zeile(rest);
  } catch (e) {
    stopp.abort(); if (signal?.aborted) throw e; if (e instanceof ModellFehler) throw e;
    throw new ModellFehler(warum || 'Das Modell auf diesem Rechner ist nicht erreichbar. Läuft Ollama?');
  } finally { clearTimeout(uhr); clearTimeout(ende); clearTimeout(hinweis); signal?.removeEventListener('abort', ab); }
  for (const t of teile.values()) aufrufe.push({ name: t.name, args: alsJson(t.args) , ...(alsJson(t.args) === undefined ? { roh: t.args.slice(0, 200) } : {}) });
  const klar = ohneDenken(text); if (!aufrufe.length) aufrufe.push(...aufrufeImText(klar, werkzeuge.map((w) => w.name)));
  return { text: klar, aufrufe };
}

/* ---------- Unsaubere Antworten kleiner Modelle ---------- */
export const ohneDenken = (s: string) => s.replace(/<(think|thinking|reasoning)>[\s\S]*?(?:<\/\1>|$)/gi, '').replace(/^[\s\S]*<\/think(?:ing)?>/i, '').trim();
/** Was man schon zeigen darf: keine Gedanken, kein halber Werkzeug-Aufruf */
function sichtbar(s: string): string { const t = ohneDenken(s).replace(/<\/?[a-z_]*$/i, ''); return /^\s*(?:[{[<`]|\w+\s*\()/.test(t) ? '' : t.split(/<tool_call>|<function=|```|\{\s*"/)[0]!.trim(); }
/** JSON mit den üblichen kleinen Fehlern; undefined = nicht zu retten */
export function alsJson(s: string): unknown {
  const t = s.trim(); if (!t) return {};
  for (const v of [t, t.replace(/[“”„]/g, '"').replace(/,\s*([}\]])/g, '$1'), t.replace(/'/g, '"').replace(/([{,]\s*)([\p{L}_]+)\s*:/gu, '$1"$2":').replace(/,\s*([}\]])/g, '$1')]) { try { let j: unknown = JSON.parse(v); if (typeof j === 'string') j = JSON.parse(j); return j; } catch { /* nächste Lesart */ } }
  return undefined;
}
/** Werkzeug-Aufrufe, die als Text kamen: JSON (auch in ``` oder <tool_call>) und <function=name><parameter=x> */
export function aufrufeImText(s: string, namen: string[]): Aufruf[] {
  const out: Aufruf[] = [];
  for (const m of s.matchAll(/<function=([\w-]+)>([\s\S]*?)(?:<\/function>|$)/g)) if (namen.includes(m[1]!)) { const args: Record<string, unknown> = {}; for (const p of m[2]!.matchAll(/<parameter=([\w-]+)>\s*([\s\S]*?)\s*(?:<\/parameter>|(?=<parameter=)|$)/g)) { const v = /^[[{]|^(?:true|false|\d+)$/.test(p[2]!) ? alsJson(p[2]!) : undefined; args[p[1]!] = v ?? p[2]!; } out.push({ name: m[1]!, args }); }
  if (out.length) return out;
  const nimm = (j: unknown) => { if (Array.isArray(j)) { j.forEach(nimm); return; } if (!j || typeof j !== 'object') return; const o = j as Record<string, unknown>, f = (o.function && typeof o.function === 'object' ? o.function : o) as Record<string, unknown>, n = f.name ?? f.tool ?? o.function; if (typeof n === 'string' && namen.includes(n)) { const a = f.arguments ?? f.parameters ?? f.args ?? {}; out.push({ name: n, args: typeof a === 'string' ? alsJson(a) : a }); } else if (Array.isArray(o.tool_calls)) o.tool_calls.forEach(nimm); };
  for (let i = 0; i < s.length && out.length < 8; i++) {
    if (s[i] !== '{' && s[i] !== '[') continue;
    let t = 0, str = false, j = i; for (; j < s.length; j++) { const c = s[j]!; if (str) { if (c === '\\') j++; else if (c === '"') str = false; } else if (c === '"') str = true; else if (c === '{' || c === '[') t++; else if (c === '}' || c === ']') { if (--t === 0) break; } }
    if (t) break; const vor = out.length; nimm(alsJson(s.slice(i, j + 1))); if (out.length > vor) i = j;
  }
  return out;
}
