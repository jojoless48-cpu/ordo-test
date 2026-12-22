/* iPhone-Fotos (HEIC) entpacken, in einem eigenen Arbeiter. libheif (LGPL) bleibt eine eigene, austauschbare Datei. */
import bau from 'libheif-js/wasm-bundle.js';
self.onmessage = async (e: MessageEvent<ArrayBuffer>) => {
  try { const l = await Promise.resolve(bau), b = new l.HeifDecoder().decode(new Uint8Array(e.data))[0]; if (!b) throw 0; const w = b.get_width(), h = b.get_height(); if (w * h > 120_000_000) throw 0; const d = new ImageData(w, h); await new Promise<void>((ja, nein) => b.display(d, (x: unknown) => (x ? ja() : nein(new Error('leer'))))); (self as unknown as Worker).postMessage(d, [d.data.buffer]); }
  catch { (self as unknown as Worker).postMessage(null); }
};
