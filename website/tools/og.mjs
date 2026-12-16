// Draws the link-preview image (1200x630) shown when a page of the site is shared, into
// website/static/assets/og.png, with the site's own fonts and the package's own numbers.
// Run after `npm run build`, and again when the numbers on it change: node website/tools/og.mjs
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '..');
const rf = await import(pathToFileURL(join(site, '..', 'dist', 'index.js')).href);
const countries = rf.getCountries('en');
const subdivisions = countries.reduce((n, c) => n + rf.getSubdivisions(c.code).length, 0);
const font = (file) => pathToFileURL(join(site, 'fonts', file)).href;

/* a few real codes for the background, in the same faint ink as the site */
const codes = ['DE', 'JP', 'MX', 'BR', 'IN', 'CA', 'IT', 'ES', 'TR', 'NG']
  .flatMap((c) => rf.getSubdivisions(c).map((s) => s.code))
  .filter((c) => /^[A-Z]{2}-[A-Z0-9]{2,3}$/.test(c));
let k = 7;
const pick = () => codes[(k = (k * 48271) % 2147483647) % codes.length];
const wall = Array.from({ length: 13 }, (_, row) =>
  Array.from(
    { length: 6 },
    (_, col) => `<span style="left:${col * 82 + (row % 2) * 41}px;top:${row * 46}px">${pick()}</span>`,
  ).join(''),
).join('');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Young Serif";src:url(${font('young-serif-latin-084d7e.woff2')})}
@font-face{font-family:"IBM Plex Sans";font-weight:400 700;src:url(${font('ibm-plex-sans-latin-868a23.woff2')})}
@font-face{font-family:"IBM Plex Mono";src:url(${font('ibm-plex-mono-latin-e5509a.woff2')})}
@font-face{font-family:"Inter";font-weight:400 700;src:url(${font('inter-latin-760735.woff2')})}
html,body{margin:0}
body{width:1200px;height:630px;background:#faf8f4;color:#1d1b18;font-family:"IBM Plex Sans";position:relative;overflow:hidden}
.wall{position:absolute;right:-50px;top:-10px;width:480px;height:650px;font:500 15px "IBM Plex Mono";color:rgba(29,27,24,.22);
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 55%);mask-image:linear-gradient(90deg,transparent,#000 55%)}
.wall span{position:absolute}
.card{position:absolute;left:80px;top:78px;width:660px}
.brand{display:flex;align-items:center;gap:16px;font:600 30px "IBM Plex Sans";letter-spacing:-.01em}
.brand svg{width:58px;height:58px}
h1{font:400 66px/1.04 "Young Serif";letter-spacing:-.015em;margin:46px 0 0}
p{font:400 23px/1.45 "IBM Plex Sans";color:#68635a;margin:22px 0 0;max-width:600px}
.facts{position:absolute;left:80px;bottom:64px;display:flex;gap:44px;font:500 17px "Inter";color:#68635a}
.facts b{display:block;font:400 32px "Young Serif";color:#4f4e2e;margin-bottom:4px}
</style></head><body>
<div class="wall">${wall}</div>
<div class="card">
  <div class="brand"><svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#3b3f28"/><path d="M32.06 0H49A15 15 0 0 1 64 15V31.94A34 34 0 0 1 32.06 0Z" fill="#535a3a"/><path d="M.06 50.34A15 15 0 0 0 14.91 64A25 25 0 0 0 .06 50.34Z" fill="#4a5033"/><g transform="translate(-2 0)" fill="none" stroke="#a39a6e" stroke-width="8"><path d="M16 53V11"/><path d="M16 15H31a8 8 0 0 1 0 16H20"/><path d="M28 31L34 40"/><path d="M33.3 39.2C36 47 40 49.5 44.5 49.3C50 49 52.5 45 52.2 39C52 36 51.6 34 51 32.5"/><path d="M29.6 42.8L38.2 37.6" stroke="#3b3f28" stroke-width="1.5"/></g><g transform="translate(49.5 25.5) scale(.92)"><path d="M0 0C-4 -5 -6 -8.5 -6 -12.5a6 6 0 0 1 12 0c0 4-2 7.5-6 12.5z" fill="#a39a6e"/><circle cy="-12.5" r="2.2" fill="#535a3a"/></g></svg>regionfield</div>
  <h1>Address forms that know every country.</h1>
  <p>The right region list, the right name, required only where the post needs it.</p>
</div>
<div class="facts"><div><b>${countries.length}</b>countries and territories</div><div><b>${subdivisions.toLocaleString('en')}</b>regions with ISO codes</div><div><b>0</b>dependencies</div></div>
</body></html>`;

const tmp = join(site, 'tools', '.og');
mkdirSync(tmp, { recursive: true });
writeFileSync(join(tmp, 'og.html'), html);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(tmp, 'og.html')).href);
  await page.evaluate(() => document.fonts.ready);
  const target = join(site, 'static', 'assets', 'og.png');
  mkdirSync(dirname(target), { recursive: true });
  await page.screenshot({ path: target });
  console.log(`wrote ${target}`);
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
