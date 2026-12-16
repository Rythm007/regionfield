// Builds the regionfield website into website/_site from the page fragments in website/pages.
// Every number and list on the site comes from the package in this repository (../dist), so the
// site cannot drift from what npm ships. Run `npm run build` first, or use `npm run site`.
//
// A page fragment starts with one comment holding its settings as JSON:
//   <!--{"title":"Docs","desc":"...","nav":"docs","credits":true,"scripts":["docs.js"]}-->
//   title, desc   the page title and its description for search results and link previews
//   search        a longer description for site search (meta claude:search); desc when missing
//   nav           which tab is active: playground, countries, docs, blog, changelog, credits
//   credits       show the credits block above the footer
//   scripts       page scripts from js/, loaded after the shared ones
//   lib           files from the site root loaded before the page scripts (lib/auto.js)
//   post, date    a blog post and its date (YYYY-MM-DD); posts get a feed entry and BlogPosting data
//   anchors       give every h2 and h3 an id and a # link, so sections can be linked to
//   noindex       keep the page out of search engines and the sitemap (404)
// Text in fragments may use {{name}} for the facts computed below, {root} for the path to the
// site root, and <!--POSTS n--> for the newest n posts.
//
// Options
//   --csp   add a Content-Security-Policy (the production build; GitHub Pages cannot send headers)
//   SITE_URL=https://example.org/path/   where the site lives (canonical links, feed, sitemap)
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(here, '..');
const out = join(here, '_site');
const SITE = (process.env.SITE_URL || 'https://rythm007.github.io/regionfield/').replace(/\/?$/, '/');
const CSP = process.argv.includes('--csp');
const rf = await import(pathToFileURL(join(pkgRoot, 'dist', 'index.js')).href);
const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8'));
const REPO = 'https://github.com/Rythm007/regionfield';

/* ---------- facts ---------- */
const countries = rf.getCountries('en');
const rows = countries.map((c) => {
  const f = rf.getAddressField(c.code);
  return {
    code: c.code,
    name: c.name,
    show: f.show,
    required: f.required,
    label: f.label,
    count: rf.getRegions(c.code).length,
    iso: rf.getSubdivisions(c.code).length,
  };
});
const shown = rows.filter((r) => r.show);
const required = shown.filter((r) => r.required);
const optional = shown.filter((r) => !r.required);
const names = (list) => list.map((r) => r.name);
const facts = {
  version: pkg.version,
  dataVersion: rf.dataVersion,
  countries: rows.length,
  subdivisions: rows.reduce((n, r) => n + r.iso, 0).toLocaleString('en'),
  shown: shown.length,
  required: required.length,
  optional: optional.length,
  hidden: rows.length - shown.length,
  requiredSome: names(required).slice(0, 6).join(', '),
  optionalSome: names(optional).slice(0, 6).join(', '),
  /* unit tests plus browser tests, as `npm run check` reports them; update when tests are added */
  tests: 208,
  year: new Date().getFullYear(),
};

/* ---------- shared layout ---------- */
/* The logo (L5): the letter R on a dark square, a planet rising in the top right with a pin
   standing on it, and a low hill in the bottom left. The planet and the hill are drawn as paths
   already cut to the rounded square, so the mark needs no clip-path ids and can appear many
   times on a page. Pages place it with <!--LOGO class-->. */
const LOGO_BODY = `<rect width="64" height="64" rx="15" fill="#3b3f28"/><path d="M32.06 0H49A15 15 0 0 1 64 15V31.94A34 34 0 0 1 32.06 0Z" fill="#535a3a"/><path d="M.06 50.34A15 15 0 0 0 14.91 64A25 25 0 0 0 .06 50.34Z" fill="#4a5033"/><g transform="translate(-2 0)" fill="none" stroke="#a39a6e" stroke-width="8"><path d="M16 53V11"/><path d="M16 15H31a8 8 0 0 1 0 16H20"/><path d="M28 31L34 40"/><path d="M33.3 39.2C36 47 40 49.5 44.5 49.3C50 49 52.5 45 52.2 39C52 36 51.6 34 51 32.5"/><path d="M29.6 42.8L38.2 37.6" stroke="#3b3f28" stroke-width="1.5"/></g><g transform="translate(49.5 25.5) scale(.92)"><path d="M0 0C-4 -5 -6 -8.5 -6 -12.5a6 6 0 0 1 12 0c0 4-2 7.5-6 12.5z" fill="#a39a6e"/><circle cy="-12.5" r="2.2" fill="#535a3a"/></g>`;
const logo = (cls) => `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">${LOGO_BODY}</svg>`;
const LOGO = logo('lg');
const NAV = [
  ['playground', 'playground.html', 'Playground'],
  ['countries', 'countries.html', 'Countries'],
  ['docs', 'docs.html', 'Docs'],
  ['blog', 'blog.html', 'Blog'],
  ['changelog', 'changelog.html', 'Changelog'],
  ['credits', 'credits.html', 'Credits'],
];
const nav = (root, active) =>
  NAV.map(([k, href, text]) => `<a href="${root}${href}"${k === active ? ' aria-current="page"' : ''}>${text}</a>`).join('');

const header = (root, active) => `<a class="skip" href="#main">Skip to content</a>
<header class="top" data-field-pinned><div class="wrap">
  <a class="logo" href="${root}index.html">${LOGO}regionfield</a>
  <nav aria-label="Main" class="dnav">${nav(root, active)}</nav>
  <a class="btn g" href="${REPO}">GitHub</a>
  <details class="mnav"><summary>Menu</summary><nav aria-label="Main, small screens">${nav(root, active)}<a href="${REPO}">GitHub</a></nav></details>
</div></header>`;

const credits = (root, rel) => `<section class="band credbar"><div class="wrap">
  <p><b>Made by Rythm007</b> and the people who report wrong data. Built on Debian's iso-codes and Google's address rules.</p>
  <div class="cta"><a class="btn g" href="${REPO}/edit/main/website/pages/${rel}">Edit this page</a><a class="btn g" href="${root}credits.html">Credits and the story behind it</a></div>
</div></section>`;

const footer = (root) => `<footer class="band"><div class="wrap">
  <div class="fgrid">
    <div><a class="logo" href="${root}index.html">${LOGO}regionfield</a><p>Country and region fields that follow each country's address rules. Open source, MIT.</p></div>
    <div><h4>Product</h4><ul><li><a href="${root}playground.html">Playground</a></li><li><a href="${root}countries.html">Countries</a></li><li><a href="${root}compare.html">Moving from iso-3166-2</a></li><li><a href="${root}changelog.html">Changelog</a></li></ul></div>
    <div><h4>Developers</h4><ul><li><a href="${root}docs.html">Docs</a></li><li><a href="${root}docs.html#api">API reference</a></li><li><a href="https://www.npmjs.com/package/regionfield">npm</a></li><li><a href="${REPO}">GitHub</a></li></ul></div>
    <div><h4>Community</h4><ul><li><a href="${root}blog.html">Blog</a></li><li><a href="${root}feed.xml">Blog feed</a></li><li><a href="${REPO}/issues/new/choose">Report wrong data</a></li><li><a href="${root}credits.html">Credits</a></li><li><a href="${root}privacy.html">Privacy</a></li></ul></div>
  </div>
  <div class="fine"><span>Code: MIT. ISO data: LGPL-2.1, from Debian iso-codes. Address rules: Google libaddressinput, Apache-2.0. Data ${facts.dataVersion}, package ${facts.version}.</span><span>No cookies, no analytics, nothing loaded from other sites. <a href="${root}privacy.html">Privacy</a></span></div>
</div></footer>`;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/* JSON inside <script>: "</" and line separators cannot end the block or break parsing */
const jsonScript = (obj) =>
  JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
const pageUrl = (rel) => SITE + (rel === 'index.html' ? '' : rel);
const longDate = (d) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDate = (d) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/* structured data, so search engines can tell what a page is */
const AUTHOR = { '@type': 'Person', name: 'Rythm007', url: 'https://github.com/Rythm007' };
function schema(meta, rel) {
  const url = pageUrl(rel);
  if (rel === 'index.html')
    return [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: 'regionfield', url: SITE },
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareSourceCode',
        name: 'regionfield',
        description: pkg.description,
        url: SITE,
        codeRepository: REPO,
        programmingLanguage: 'TypeScript',
        runtimePlatform: ['Node.js', 'Web browsers'],
        license: 'https://opensource.org/licenses/MIT',
        version: pkg.version,
        author: AUTHOR,
      },
    ];
  if (rel === 'countries.html')
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        name: 'ISO 3166-2 subdivisions with address-form rules for every country',
        description: `${facts.subdivisions} ISO 3166-2 subdivisions of ${facts.countries} countries and territories, with what an address form should do with each country's region field: show it or hide it, require it or not, and what to call it. Built from Debian iso-codes and Google libaddressinput, refreshed monthly.`,
        url,
        version: facts.dataVersion,
        license: 'https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html',
        creator: AUTHOR,
        isBasedOn: ['https://salsa.debian.org/iso-codes-team/iso-codes', 'https://github.com/google/libaddressinput'],
        keywords: ['ISO 3166-2', 'subdivisions', 'regions', 'states', 'provinces', 'address forms'],
        spatialCoverage: { '@type': 'Place', name: 'World' },
        distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: SITE + 'lib/countries.json' }],
      },
    ];
  if (meta.post)
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: meta.title,
        description: meta.desc,
        datePublished: meta.date,
        dateModified: meta.updated || meta.date,
        author: AUTHOR,
        mainEntityOfPage: url,
        image: SITE + 'assets/og.png',
      },
    ];
  return [];
}

const POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; upgrade-insecure-requests";

function page(meta, body, root, rel) {
  const scripts = ['data.js', 'field.js', 'cursor.js', 'site.js', ...(meta.scripts || [])];
  const pre = (meta.lib || []).map((s) => `<script src="${root}${s}"></script>`).join('\n');
  const title =
    meta.title === 'regionfield' ? 'regionfield: address forms that know every country' : `${meta.title} · regionfield`;
  const url = pageUrl(rel);
  const ld = schema(meta, rel)
    .map((o) => `<script type="application/ld+json">${jsonScript(o)}</script>`)
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${CSP ? `<meta http-equiv="Content-Security-Policy" content="${POLICY}">\n` : ''}<title>${esc(title)}</title>
<meta name="description" content="${esc(meta.desc)}">
<meta name="claude:search" content="${esc(meta.search || meta.desc)}">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#faf8f4" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#161519" media="(prefers-color-scheme: dark)">
${meta.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta property="og:site_name" content="regionfield">
<meta property="og:type" content="${meta.post ? 'article' : 'website'}">
<meta property="og:title" content="${esc(meta.title === 'regionfield' ? title : meta.title)}">
<meta property="og:description" content="${esc(meta.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="regionfield: address forms that know every country">
<meta name="twitter:card" content="summary_large_image">
${meta.post ? `<meta property="article:published_time" content="${meta.date}">\n` : ''}<link rel="icon" href="${root}assets/icon.svg" type="image/svg+xml">
<link rel="alternate" type="application/atom+xml" title="regionfield blog" href="${root}feed.xml">
<link rel="preload" href="${root}assets/fonts/young-serif-latin-084d7e.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}assets/fonts/ibm-plex-sans-latin-868a23.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/site.css">
${ld}
</head>
<body data-page="${meta.nav || ''}">
<canvas id="field" aria-hidden="true"></canvas>
${header(root, meta.nav)}
<main id="main">
${body}
</main>
${meta.credits ? credits(root, rel) : ''}
${footer(root)}
${pre}
${scripts.map((s) => `<script src="${root}assets/${s}"></script>`).join('\n')}
</body>
</html>
`;
}

/* ids and # links for h2 and h3, so any section can be linked to */
const slug = (text) =>
  text
    .replace(/<[^>]+>/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&[a-z]+;/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
function anchors(html) {
  const used = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  /* asides and headings styled as labels (kicker, next) are left alone */
  const link = (part) =>
    part.replace(/<(h[23])((?:\s[^>]*)?)>([\s\S]*?)<\/\1>/g, (all, tag, attrs, inner) => {
      if (/\sclass="[^"]*\b(kicker|next)\b/.test(attrs)) return all;
      let id = (attrs.match(/\sid="([^"]+)"/) || [])[1];
      if (!id) {
        const base = slug(inner) || 'section';
        id = base;
        for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
        attrs += ` id="${id}"`;
        used.add(id);
      }
      return `<${tag}${attrs}>${inner}<a class="hash" href="#${id}" aria-label="Link to this section">#</a></${tag}>`;
    });
  return html
    .split(/(<aside[\s\S]*?<\/aside>)/)
    .map((part, i) => (i % 2 ? part : link(part)))
    .join('');
}

/* reading time, from the words in the page */
const minutes = (html) =>
  Math.max(
    1,
    Math.round(
      html
        .replace(/<[^>]+>/g, ' ')
        .split(/\s+/)
        .filter(Boolean).length / 230,
    ),
  );

/* ---------- build ---------- */
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });

const fill = (text, local) =>
  text
    .replace(/<!--LOGO ([\w-]+)-->/g, (_, cls) => logo(cls))
    .replace(/\{\{(\w+)\}\}/g, (_, k) => {
      const v = k in local ? local[k] : facts[k];
      if (v === undefined) throw new Error(`unknown fact {{${k}}}`);
      return esc(v);
    });

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const posts = [],
  indexed = [];
for (const file of walk(join(here, 'pages')).filter((f) => f.endsWith('.html'))) {
  const src = readFileSync(file, 'utf8');
  const m = src.match(/^<!--(\{.*?\})-->\n/s);
  if (!m) throw new Error(`${file}: missing settings comment`);
  const meta = JSON.parse(m[1]);
  const rel = relative(join(here, 'pages'), file).split('\\').join('/');
  /* the 404 page is served at any address, so it links from the site's own path */
  const root = meta.noindex ? new URL(SITE).pathname : '../'.repeat(rel.split('/').length - 1);
  let body = src.slice(m[0].length);
  body = fill(body, { minutes: minutes(body), date: meta.date ? longDate(meta.date) : '' }).replaceAll('{root}', root);
  if (meta.anchors) body = anchors(body);
  if (meta.post) posts.push({ ...meta, href: rel, minutes: minutes(body) });
  if (!meta.noindex) indexed.push({ rel, date: meta.updated || meta.date });
  mkdirSync(dirname(join(out, rel)), { recursive: true });
  writeFileSync(join(out, rel), page(meta, body, root, rel));
}

/* blog lists: newest first, written into the pages that hold a <!--POSTS n--> marker */
posts.sort((a, b) => b.date.localeCompare(a.date));
const postList = (n, root) =>
  posts
    .slice(0, n)
    .map(
      (p) =>
        `<a href="${root}${p.href}"><time datetime="${p.date}">${shortDate(p.date)}</time><div><h3>${esc(p.title)}</h3><p>${esc(p.desc)}</p><small>${p.minutes} minute read</small></div></a>`,
    )
    .join('\n');
for (const file of walk(out).filter((f) => f.endsWith('.html'))) {
  const s = readFileSync(file, 'utf8');
  const root = '../'.repeat(relative(out, file).split(/[\\/]/).length - 1);
  const t = s.replace(/<!--POSTS (\d+)-->/g, (_, n) => postList(+n, root));
  if (t !== s) writeFileSync(file, t);
}

/* the blog feed (Atom) and the sitemap */
const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const newest = posts.length ? posts[0].updated || posts[0].date : `${facts.year}-01-01`;
writeFileSync(
  join(out, 'feed.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>regionfield blog</title>
  <subtitle>Notes on address forms, ISO 3166-2 and how regionfield decides what each region field should do.</subtitle>
  <id>${SITE}blog.html</id>
  <link rel="alternate" href="${SITE}blog.html"/>
  <link rel="self" href="${SITE}feed.xml"/>
  <updated>${newest}T12:00:00Z</updated>
  <author><name>Rythm007</name><uri>https://github.com/Rythm007</uri></author>
${posts
  .map(
    (p) => `  <entry>
    <title>${xml(p.title)}</title>
    <id>${SITE}${p.href}</id>
    <link rel="alternate" href="${SITE}${p.href}"/>
    <published>${p.date}T12:00:00Z</published>
    <updated>${p.updated || p.date}T12:00:00Z</updated>
    <summary>${xml(p.desc)}</summary>
  </entry>`,
  )
  .join('\n')}
</feed>
`,
);
indexed.sort((a, b) => (a.rel === 'index.html' ? -1 : b.rel === 'index.html' ? 1 : a.rel.localeCompare(b.rel)));
writeFileSync(
  join(out, 'sitemap.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexed.map((p) => `  <url><loc>${pageUrl(p.rel)}</loc>${p.date ? `<lastmod>${p.date}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`,
);

/* assets: one stylesheet, the fonts with their licences, the scripts, the icon and the preview image */
const css = ['fonts', 'base', 'pages', 'cursor', 'print']
  .map((n) => readFileSync(join(here, 'css', `${n}.css`), 'utf8'))
  .join('\n');
writeFileSync(join(out, 'assets', 'site.css'), css);
cpSync(join(here, 'fonts'), join(out, 'assets', 'fonts'), { recursive: true });
for (const f of readdirSync(join(here, 'js'))) cpSync(join(here, 'js', f), join(out, 'assets', f));
cpSync(join(here, 'static'), out, { recursive: true });
writeFileSync(join(out, 'assets', 'icon.svg'), LOGO.replace('<svg class="lg"', '<svg xmlns="http://www.w3.org/2000/svg"'));

/* page data: the background codes and the three monitor countries */
const wallFrom = [
  'DE',
  'JP',
  'ES',
  'MX',
  'US',
  'BR',
  'IN',
  'CA',
  'FR',
  'IT',
  'AU',
  'GB',
  'CN',
  'NG',
  'AR',
  'TR',
  'PH',
  'ID',
  'RU',
  'ZA',
  'KE',
  'EG',
  'SE',
  'PL',
  'NL',
  'PT',
  'CH',
  'AT',
  'GR',
  'KR',
  'TH',
  'VN',
  'CO',
  'PE',
  'CL',
];
const mon = {};
for (const c of ['DE', 'JP', 'MX', 'US']) {
  const f = rf.getAddressField(c);
  const r = rf.getRegions(c);
  mon[c] = {
    name: rf.getCountry(c, 'en').name,
    show: f.show,
    required: f.required,
    label: f.label,
    regions: r.map((x) => x.name),
    rc: r.map((x) => x.code),
  };
}
const data = { wall: wallFrom.flatMap((c) => rf.getSubdivisions(c).map((s) => s.code)), mon };
writeFileSync(
  join(out, 'assets', 'data.js'),
  `/* generated by website/build.mjs from regionfield ${pkg.version} */\nwindow.RF_DATA=${JSON.stringify(data)};\nwindow.RF_VERSION=${JSON.stringify(pkg.version)};\n`,
);

/* the real package, as a site would self-host it: auto.js with regions/ beside it */
mkdirSync(join(out, 'lib'), { recursive: true });
cpSync(join(pkgRoot, 'dist', 'auto.js'), join(out, 'lib', 'auto.js'));
cpSync(join(pkgRoot, 'dist', 'regions'), join(out, 'lib', 'regions'), { recursive: true });
writeFileSync(join(out, 'lib', 'countries.json'), JSON.stringify(rows));

const files = walk(out);
console.log(
  `built ${files.length} files, ${(files.reduce((n, f) => n + statSync(f).size, 0) / 1024).toFixed(0)} KB, ${posts.length} posts${CSP ? ', with CSP' : ''}`,
);
