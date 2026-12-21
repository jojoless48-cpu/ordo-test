/* Baut den KI-Kern als einzelnes Skript für die Testversion: ../ordo/ki-core.js (globaler Name OrdoKI) */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
await build({ entryPoints: [here('./core-entry.ts')], bundle: true, format: 'iife', globalName: 'OrdoKI', minify: true, target: 'es2019', outfile: here('../../ordo/ki-core.js'),
  banner: { js: '/* ORDO KI-Kern · erzeugt aus app/ai (npm run build:ki) – nicht von Hand ändern */' } });
console.log('ordo/ki-core.js gebaut');
