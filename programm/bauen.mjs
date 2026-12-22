// Baut die Oberfläche für das Programm nach programm/app (ohne Gast-Seite: Gäste kommen im Browser)
import { execFileSync } from 'node:child_process'; import { cpSync, rmSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { join } from 'node:path';
const hier = fileURLToPath(new URL('.', import.meta.url)), app = join(hier, '../app');
execFileSync(process.execPath, ['web/build.mjs', '--programm', '--base44=6b2aeb0230df19a80ca86a07'], { cwd: app, stdio: 'inherit' });
rmSync(join(hier, 'app'), { recursive: true, force: true }); cpSync(join(app, 'web/public'), join(hier, 'app'), { recursive: true, filter: (f) => !/[\\/](meet\.html|gast[^\\/]*|sw\.js)$/.test(f) });

const { buildSync } = await import('esbuild'); buildSync({ entryPoints: [join(hier, 'post.ts')], outfile: join(hier, 'post.cjs'), bundle: true, platform: 'node', target: 'node22', format: 'cjs', minify: true, legalComments: 'none', external: ['electron'], logLevel: 'error' });
