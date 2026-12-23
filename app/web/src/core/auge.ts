/* Fotos lesen, ganz auf dem Gerät: Text (Tesseract) und QR-Codes (ZXing). Beide Teile liefert Unyo selbst aus, nichts wird hochgeladen oder nachgeladen. */
import { createWorker, PSM, type Worker as Leser } from 'tesseract.js';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { dayOf } from './calendar.js';
import type { Day } from './model.js';
import type { Zeile } from './visitenkarte.js';

const DA = (f: string) => new URL('./lesen/' + f, location.href).href;
export interface Gelesen { zeilen: Zeile[]; codes: string[]; bild: string; tag: Day }
export class BildFehler extends Error {}
let leser: Promise<Leser> | null = null, codesBereit = false;
const hole = () => (leser ??= createWorker(['deu', 'eng'], 1, { workerPath: DA('leser.js'), corePath: DA('kern.js'), langPath: DA('').replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none', gzip: true }).then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, preserve_interword_spaces: '1', debug_file: '/dev/null' } as Parameters<Leser['setParameters']>[0]); return w; }).catch((e) => { leser = null; throw e; }));
/** Speicher freigeben, wenn der Stapel fertig ist */
export async function augeZu(): Promise<void> { const l = leser; leser = null; await (await l?.catch(() => null))?.terminate(); }

async function heic(b: Blob): Promise<ImageBitmap> {
  const w = new Worker(DA('heic.js')); try { const d = await new Promise<ImageData>(async (ja, nein) => { w.onmessage = (e: MessageEvent<ImageData | null>) => (e.data ? ja(e.data) : nein(new Error('heic'))); w.onerror = () => nein(new Error('heic')); const a = await b.arrayBuffer(); w.postMessage(a, [a]); }); return await createImageBitmap(d); } finally { w.terminate(); }
}
async function lade(f: Blob): Promise<ImageBitmap> {
  if (f.size > 60_000_000) throw new BildFehler('Dieses Bild ist zu groß.'); try { return await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { /* iPhone-Format? */ }
  try { return await heic(f); } catch { throw new BildFehler('Dieses Bild lässt sich nicht öffnen.'); }
}
const flaeche = (b: CanvasImageSource & { width: number; height: number }, max: number, dreh = 0) => { const z = Math.min(max / Math.max(b.width, b.height), 3), w = Math.round(b.width * z), h = Math.round(b.height * z), q = dreh % 180 !== 0, c = document.createElement('canvas'); c.width = q ? h : w; c.height = q ? w : h; const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate((dreh * Math.PI) / 180); x.drawImage(b, -w / 2, -h / 2, w, h); return c; };
/** Schatten und Farbverlauf herausrechnen, helle Schrift auf dunklem Grund umkehren: danach ist es Schwarz auf Weiß */
function klar(c: HTMLCanvasElement): HTMLCanvasElement {
  const x = c.getContext('2d')!, { width: w, height: h } = c, d = x.getImageData(0, 0, w, h), k = document.createElement('canvas'); k.width = Math.max(1, w >> 5); k.height = Math.max(1, h >> 5); const kx = k.getContext('2d', { willReadFrequently: true })!; kx.imageSmoothingQuality = 'high'; kx.drawImage(c, 0, 0, k.width, k.height);
  const g = document.createElement('canvas'); g.width = w; g.height = h; const gx = g.getContext('2d', { willReadFrequently: true })!; gx.drawImage(k, 0, 0, w, h); const u = gx.getImageData(0, 0, w, h).data, p = d.data;
  for (let i = 0; i < p.length; i += 4) { const a = p[i]! * 0.3 + p[i + 1]! * 0.59 + p[i + 2]! * 0.11, b = u[i]! * 0.3 + u[i + 1]! * 0.59 + u[i + 2]! * 0.11, v = b < 105 ? 255 - Math.min(255, Math.max(0, a - b) * (255 / Math.max(60, 215 - b))) : Math.min(255, (a / Math.max(1, b)) * 248); p[i] = p[i + 1] = p[i + 2] = v; }
  x.putImageData(d, 0, 0); return c;
}
async function text(c: HTMLCanvasElement): Promise<{ zeilen: Zeile[]; guete: number }> {
  const { data } = await (await hole()).recognize(c, {}, { blocks: true, text: false }), zeilen: Zeile[] = [];
  for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) { const ws = l.words.filter((w) => w.text.trim()); if (!ws.length) continue; const s = ws.map((w) => w.confidence).sort((a, b) => a - b); zeilen.push({ t: ws.map((w) => w.text).join(' '), sicher: s[Math.floor(s.length / 2)]! * 0.6 + s[0]! * 0.4, h: l.bbox.y1 - l.bbox.y0, y: l.bbox.y0, x: l.bbox.x0, x2: l.bbox.x1 }); }
  zeilen.sort((a, b) => a.y - b.y); return { zeilen, guete: zeilen.filter((z) => z.sicher > 60).reduce((n, z) => n + z.t.replace(/[^\p{L}\p{N}]/gu, '').length, 0) };
}
/** Aufnahmetag steht als Text in den Bilddaten, bei JPEG wie bei HEIC; sonst gilt das Datum der Datei */
async function aufnahme(f: File): Promise<Day> { const t = new TextDecoder('latin1').decode(await f.slice(0, 30_000_000).arrayBuffer()), m = /(20\d\d):([01]\d):([0-3]\d) [0-2]\d:[0-5]\d:[0-5]\d/.exec(t); const d = m ? `${m[1]}-${m[2]}-${m[3]}` : dayOf(new Date(f.lastModified || Date.now())); return d; }

export async function sieh(f: File): Promise<Gelesen> {
  const tag = await aufnahme(f), b = await lade(f); try {
    if (!codesBereit) { prepareZXingModule({ overrides: { locateFile: () => DA('codes.wasm') } }); codesBereit = true; }
    const roh = flaeche(b, 1800), codes = [...new Set((await readBarcodes(roh.getContext('2d')!.getImageData(0, 0, roh.width, roh.height), { formats: ['QRCode', 'MicroQRCode', 'DataMatrix', 'Aztec'], tryHarder: true, maxNumberOfSymbols: 6 }).catch(() => [])).map((c) => c.text).filter(Boolean))];
    let best = await text(klar(flaeche(b, 2000))), dreh = 0; if (best.guete < 40) for (const d of [90, 270, 180]) { const v = await text(klar(flaeche(b, 2000, d))); if (v.guete > best.guete * 1.3 + 8) { best = v; dreh = d; } if (best.guete > 60) break; }
    const k = flaeche(b, 1100, dreh); return { zeilen: best.zeilen, codes, tag, bild: k.toDataURL('image/jpeg', 0.72) };
  } finally { b.close(); }
}
