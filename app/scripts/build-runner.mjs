// Bundles src/runner/background.ts (+ engine, fflate) into public/runners/background.js for @capacitor/background-runner.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const here = fileURLToPath(new URL('..', import.meta.url));
await build({
  entryPoints: [resolve(here, 'src/runner/background.ts')],
  outfile: resolve(here, 'public/runners/background.js'),
  bundle: true, format: 'iife', target: 'es2020', minify: true, legalComments: 'none',
  alias: { '@clearspot/engine': resolve(here, '../packages/engine/src/index.ts') },
});
console.log('runner: public/runners/background.js');
