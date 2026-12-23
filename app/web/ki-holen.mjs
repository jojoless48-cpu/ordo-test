// Holt den ausführbaren Teil der Browser-KI (MLC, Apache-2.0) in web/ki. Feste Fassung, jede Datei gegen ihre Prüfsumme; Unyo liefert sie danach selbst aus.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), 'ki'), von = 'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/b8abdcc3cf23f1ad9ad72c865377d246961ffdc4/web-llm-models/v0_2_87/base/';
const DATEIEN = {
  'Qwen3-1.7B-q4f16_1': '363f4dbb789f0518e52295d1f4685d2d61feae4ac4e2a6a95621e4af29450bd7', 'Qwen3-1.7B-q4f32_1': '55d24798dbc00bc3ab8a05eb94fb4833d3760c6de911f8f264c3f6e282014fab',
  'Qwen3-4B-q4f16_1': '2afc399ed01d8ae641beac0528567c8ce22e8c9c7203ba0827c44e13c62be99c', 'Qwen3-4B-q4f32_1': 'f6d8c6c75b50aed1189f3646c3a38a06df16fe05f4253d7f51a3bcf936af4859',
};
const summe = (b) => createHash('sha256').update(b).digest('hex'); mkdirSync(dir, { recursive: true });
for (const [n, soll] of Object.entries(DATEIEN)) {
  const f = join(dir, n + '.wasm'); if (existsSync(f) && summe(readFileSync(f)) === soll) continue;
  const r = await fetch(von + n + '_cs1k-webgpu.wasm'); if (!r.ok) throw new Error(`${n}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()); if (summe(b) !== soll) throw new Error(`${n}: Prüfsumme stimmt nicht, Datei verworfen.`);
  writeFileSync(f, b); console.log('geladen:', n, (b.length / 1e6).toFixed(1), 'MB');
}
