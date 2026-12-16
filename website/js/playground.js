/* Playground: the real regionfield script (lib/auto.js, with lib/regions/ beside it, exactly as a
   site self-hosts it) on a real form. Each option is an attribute from the docs; changing one
   rebuilds the form with new selects and calls regionfield.enhance() on them, as a page that
   adds fields later would. Nothing here imitates the widget: what you see is what it does. */
{
  const $ = (id) => document.getElementById(id);
  const live = $('live'),
    html = $('phtml'),
    sent = $('psent');
  const opt = { lang: $('olang'), show: $('oshow'), top: $('otop'), cfmt: $('ocfmt'), rfmt: $('orfmt') };
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let current = location.hash.length === 3 ? location.hash.slice(1).toUpperCase() : 'JP';
  /* sample addresses for the quick picks; the region is always left for the visitor to choose */
  const SAMPLES = {
    JP: ['1-1 Marunouchi, Chiyoda-ku', '100-0005', 'Tokyo'],
    DE: ['Torstraße 12', '10119', 'Berlin'],
    ES: ['Calle de Alcalá 50', '28014', 'Madrid'],
    MX: ['Av. Paseo de la Reforma 222, Juárez', '06600', 'Ciudad de México'],
    US: ['350 Fifth Avenue', '10118', 'New York'],
    TR: ['Atatürk Bulvarı 25, Çankaya', '06420', 'Ankara'],
    IN: ['12 MG Road', '560001', 'Bengaluru'],
  };
  const sample = (cc) => {
    const a = SAMPLES[cc];
    if (!a) return;
    [$('pstreet').value, $('ppost').value, $('pcity').value] = a;
  };

  /* "tr, de" -> "TR,DE"; anything that is not a two-letter code is dropped */
  const topList = () => (opt.top.value.toUpperCase().match(/\b[A-Z]{2}\b/g) || []).join(',');

  /* the attributes the current options put on each select, in the order the docs list them */
  function attrs() {
    const c = [
      ['data-country', ''],
      ['data-selected', current],
    ];
    const r = [['data-region', '']];
    if (topList()) c.push(['data-top', topList()]);
    if (opt.cfmt.value !== 'code') c.push(['data-format', opt.cfmt.value]);
    if (opt.rfmt.value !== 'code') r.push(['data-format', opt.rfmt.value]);
    if (opt.show.value === 'always') r.push(['data-show', 'always']);
    return { c, r };
  }

  const tag = (name, id, list) =>
    `&lt;select id=<span class="s">"${id}"</span> name=<span class="s">"${id}"</span>${list.map(([k, v]) => ` <span class="k">${k}</span>${v ? `=<span class="s">"${esc(v)}"</span>` : ''}`).join('')}&gt;&lt;/select&gt;`;

  function snippet() {
    const { c, r } = attrs();
    const lang = opt.lang.value;
    html.innerHTML =
      `<span class="c">&lt;!-- once per page --&gt;</span>\n&lt;script src=<span class="s">"https://cdn.jsdelivr.net/npm/regionfield@${esc(window.RF_VERSION || '0.1.0')}"</span>&gt;&lt;/script&gt;\n\n` +
      `&lt;form lang=<span class="s">"${lang}"</span>&gt;\n  &lt;label for=<span class="s">"country"</span>&gt;Country&lt;/label&gt;\n  ${tag(
        'country',
        'country',
        c.filter(([k]) => k !== 'data-selected'),
      )}\n\n` +
      `  &lt;div <span class="k">data-region-field</span>&gt;\n    &lt;label for=<span class="s">"region"</span> <span class="k">data-region-label</span>&gt;Region&lt;/label&gt;\n    ${tag('region', 'region', r)}\n  &lt;/div&gt;\n&lt;/form&gt;`;
  }

  /* a fresh pair of selects: the widget wires each select once, so new options need new elements */
  function build() {
    const { c, r } = attrs();
    live.lang = opt.lang.value;
    const country = document.createElement('select');
    const region = document.createElement('select');
    country.id = country.name = 'country';
    region.id = region.name = 'region';
    for (const [k, v] of c) country.setAttribute(k, v);
    for (const [k, v] of r) region.setAttribute(k, v);
    $('pcwrap').replaceChildren(country);
    $('prwrap').replaceChildren(region);
    sent.textContent = 'Nothing sent yet. Choose a region and press Submit.';
    window.regionfield.enhance(live);
    snippet();
  }

  /* what the widget tells your code after every change */
  live.addEventListener('regionfield:update', (e) => {
    const { country, field, regions } = e.detail;
    if (country) current = country;
    const t = $('preq');
    t.hidden = !field || !field.show;
    if (field && field.show) {
      t.textContent = field.required ? 'Required' : 'Optional';
      t.className = field.required ? 'tagr' : 'tagr opt';
    }
    $('phid').hidden = !field || field.show;
    $('ecountry').textContent = country || '(none)';
    $('efield').textContent = field ? JSON.stringify(field) : 'undefined';
    $('eregions').textContent =
      field && field.show
        ? `${regions.length}: ${regions
            .slice(0, 3)
            .map((x) => x.name)
            .join(', ')}${regions.length > 3 ? ', …' : ''}`
        : '0';
    $('erequired').textContent = $('region').required ? 'yes' : 'no';
    $('edisabled').textContent = $('region').disabled ? 'yes, so it is not submitted' : 'no';
    if (country && history.replaceState) history.replaceState(null, '', '#' + country.toLowerCase());
  });

  /* Submit runs the browser's own validation, then shows exactly what the form would send */
  $('pform').addEventListener('submit', (e) => {
    e.preventDefault();
    const pairs = [...new FormData(e.target)].map(([k, v]) => `${k} = ${JSON.stringify(v)}`);
    sent.textContent =
      pairs.join('\n') + (pairs.some((p) => p.startsWith('region')) ? '' : '\n(no region: the field is hidden and disabled)');
  });
  $('pform').addEventListener(
    'invalid',
    (e) =>
      (sent.textContent =
        e.target.id === 'region'
          ? 'Blocked by the browser: this country requires a region.'
          : `Blocked by the browser: ${e.target.labels[0].textContent} is empty.`),
    true,
  );

  for (const el of Object.values(opt)) el.addEventListener('change', build);
  opt.top.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), build()));
  $('preset').addEventListener('click', () => {
    opt.lang.value = 'en';
    opt.show.value = 'auto';
    opt.top.value = '';
    opt.cfmt.value = 'code';
    opt.rfmt.value = 'code';
    build();
  });
  /* quick picks: data-selected takes a code in every format, so a rebuild picks the country */
  $('picks').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    current = b.dataset.k;
    sample(current);
    build();
  });

  sample(current);
  if (window.regionfield) build();
  else {
    $('pcwrap').textContent = 'The regionfield script did not load.';
  }
}
