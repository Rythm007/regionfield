/**
 * Builds the package into dist/:
 *
 *   dist/index.js, lazy.js, widget.js (+ .d.ts)   ES modules compiled by tsc
 *   dist/generated/...                             data modules they import
 *   dist/regions/XX.json                           one data file per country
 *   dist/auto.js                                   the <script> build, bundled by esbuild
 *
 * Run with `npm run build`.
 */
import { execFileSync } from 'node:child_process';
import { cp, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = new URL('../', import.meta.url);
const root = fileURLToPath(ROOT);
const run = (command: string, args: string[]) => execFileSync(command, args, { cwd: root, stdio: 'inherit' });

const { version } = JSON.parse(await readFile(new URL('package.json', ROOT), 'utf8')) as { version: string };

run(process.execPath, ['scripts/build-data.ts']);
await rm(new URL('dist/', ROOT), { recursive: true, force: true });
run(process.execPath, [fileURLToPath(new URL('node_modules/typescript/bin/tsc', ROOT)), '-p', 'tsconfig.build.json']);
await cp(new URL('src/generated/json/', ROOT), new URL('dist/regions/', ROOT), { recursive: true });

await build({
  entryPoints: [fileURLToPath(new URL('src/auto.ts', ROOT))],
  outfile: fileURLToPath(new URL('dist/auto.js', ROOT)),
  bundle: true,
  format: 'iife',
  minify: true,
  target: ['es2018'],
  define: { __VERSION__: JSON.stringify(version) },
  legalComments: 'none',
  banner: { js: `/*! regionfield ${version} | MIT, data LGPL-2.1-or-later | https://www.npmjs.com/package/regionfield */` },
});

console.log(`Built regionfield ${version} into dist/.`);
