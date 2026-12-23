/* Das Sprachmodell im Browser: läuft in einem eigenen Arbeiter auf der Grafikkarte dieses Geräts (WebGPU).
   Der ausführbare Teil (*.wasm) kommt mit Unyo; von huggingface.co kommen nur die Modelldaten, einmal, danach liegen sie im Speicher des Browsers.
   Eigenes kleines Protokoll, damit die App selbst nichts von der Bibliothek lädt. */
import { MLCEngine, hasModelInCache, deleteModelAllInfoInCache, type AppConfig, type ChatCompletionMessageParam } from '@mlc-ai/web-llm';

type Ein = { n: number } & ({ t: 'laden'; id: string } | { t: 'da'; ids: string[] } | { t: 'weg'; id: string } | { t: 'frage'; id: string; nachrichten: { role: 'system' | 'user' | 'assistant'; content: string }[]; max: number } | { t: 'halt' });
const FAMILIE: Record<string, { hf: string; lib: string }> = {
  'ordo-klein': { hf: 'Qwen3-1.7B', lib: 'Qwen3-1.7B' }, 'ordo-gut': { hf: 'Qwen3-4B', lib: 'Qwen3-4B' },
};
let f16 = true, engine: MLCEngine | null = null, geladen = '', halt = false, reihe: Promise<unknown> = Promise.resolve();
const sag = (m: unknown) => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);
const echt = (id: string) => `${FAMILIE[id]!.hf}-${f16 ? 'q4f16_1' : 'q4f32_1'}-MLC`;
const config = (): AppConfig => ({ model_list: Object.keys(FAMILIE).map((id) => ({
  model: `https://huggingface.co/mlc-ai/${echt(id)}`, model_id: echt(id), model_lib: new URL(`./ki/${FAMILIE[id]!.lib}-${f16 ? 'q4f16_1' : 'q4f32_1'}.wasm`, self.location.href).href,
  ...(f16 ? { required_features: ['shader-f16'] } : {}), overrides: { context_window_size: 8192 },
})) });
/** Kann dieses Gerät das? Entscheidet auch, welche Fassung passt */
const pruefe = (async () => {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(o?: object): Promise<{ features: Set<string>; limits: { maxStorageBufferBindingSize: number } } | null> } }).gpu;
  const a = await gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null); if (!a) return false;
  f16 = a.features.has('shader-f16'); return true;
})();

async function bereit(id: string, melde: (p: number, text: string) => void): Promise<MLCEngine> {
  if (engine && geladen === id) return engine;
  if (engine) { await engine.unload().catch(() => {}); engine = null; geladen = ''; }
  const e = new MLCEngine({ appConfig: config(), initProgressCallback: (r) => melde(r.progress, r.text) });
  await e.reload(echt(id)); engine = e; geladen = id; return e;
}
async function tu(m: Ein): Promise<void> {
  const ok = await pruefe, antwort = (x: object) => sag({ n: m.n, ...x });
  try {
    if (m.t === 'da') { const da: string[] = []; if (ok) for (const id of m.ids) if (await hasModelInCache(echt(id), config())) da.push(id); antwort({ t: 'fertig', geht: ok, da }); return; }
    if (!ok) { antwort({ t: 'fehler', grund: 'keine-grafik' }); return; }
    if (m.t === 'weg') { if (geladen === m.id && engine) { await engine.unload(); engine = null; geladen = ''; } await deleteModelAllInfoInCache(echt(m.id), config()); antwort({ t: 'fertig' }); return; }
    if (m.t === 'laden') { await bereit(m.id, (p, text) => antwort({ t: 'stand', p, text })); antwort({ t: 'fertig' }); return; }
    if (m.t === 'frage') {
      halt = false; const e = await bereit(m.id, () => antwort({ t: 'warte' })); if (halt) { antwort({ t: 'fertig', text: '' }); return; }
      await e.resetChat();
      const s = await e.chat.completions.create({ stream: true, temperature: 0, max_tokens: m.max, messages: m.nachrichten as ChatCompletionMessageParam[], extra_body: { enable_thinking: false } });
      let text = ''; for await (const c of s) { if (halt) { e.interruptGenerate(); continue; } const d = c.choices[0]?.delta?.content; if (d) { text += d; antwort({ t: 'text', text }); } }
      antwort({ t: 'fertig', text });
    }
  } catch (x) { const s = String((x as Error)?.message ?? x); if (/device|lost|memory|allocation|destroyed/i.test(s)) { engine = null; geladen = ''; } antwort({ t: 'fehler', grund: /quota|storage|disk/i.test(s) ? 'platz' : /fetch|network|cache\.add|load failed/i.test(s) ? 'netz' : /memory|allocation|buffer|lost/i.test(s) ? 'speicher' : 'sonst', text: s.slice(0, 300) }); }
}
self.onmessage = (e: MessageEvent<Ein>) => { const m = e.data; if (m.t === 'halt') { halt = true; return; } reihe = reihe.then(() => tu(m)); };
