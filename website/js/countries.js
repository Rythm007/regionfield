/* Countries: all 249, from lib/countries.json (written by the build from the package). A row
   opens the country's full list, read from the same lib/regions/XX.json file the widget loads.
   countries.html#jp opens Japan. */
{
  const $ = (id) => document.getElementById(id);
  const body = $('cbody'),
    q = $('cq'),
    count = $('ccount');
  const word = (l) => l.charAt(0).toUpperCase() + l.slice(1).replace('_', '-');
  const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let rows = [],
    filter = 'all';
  const lists = new Map();

  const state = (r) => (!r.show ? 'hidden' : r.required ? 'required' : 'optional');

  function cell(text, cls) {
    const td = document.createElement('td');
    td.textContent = text;
    if (cls) td.className = cls;
    return td;
  }

  function row(r) {
    const tr = document.createElement('tr');
    tr.className = 'c';
    tr.dataset.code = r.code;
    const name = document.createElement('td');
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<span class="cc"></span><span></span>';
    b.firstChild.textContent = r.code;
    b.lastChild.textContent = r.name;
    name.append(b);
    const s = state(r);
    const tag = document.createElement('td');
    const t = document.createElement('span');
    t.className = s === 'required' ? 'tagr req' : s === 'optional' ? 'tagr opt' : 'no';
    t.textContent = s === 'required' ? 'Required' : s === 'optional' ? 'Optional' : 'Hidden';
    tag.append(t);
    tr.append(
      name,
      cell(r.show ? word(r.label) : 'None', r.show ? '' : 'no'),
      cell(r.show ? r.count : '—', r.show ? '' : 'no'),
      tag,
      cell(r.iso, 'hide-s'),
    );
    return tr;
  }

  function draw() {
    const term = fold(q.value.trim());
    const shown = rows.filter(
      (r) => (filter === 'all' || state(r) === filter) && (!term || fold(r.name).includes(term) || r.code.toLowerCase() === term),
    );
    body.replaceChildren(...shown.map(row));
    count.textContent = `${shown.length} of ${rows.length} countries`;
  }

  async function open(tr) {
    const next = tr.nextElementSibling;
    const btn = tr.querySelector('button');
    if (next && next.classList.contains('det')) {
      next.remove();
      tr.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      return;
    }
    const code = tr.dataset.code;
    const r = rows.find((x) => x.code === code);
    const det = document.createElement('tr');
    det.className = 'det';
    const td = document.createElement('td');
    td.colSpan = 5;
    const box = document.createElement('div');
    box.className = 'box';
    box.textContent = 'Loading…';
    td.append(box);
    det.append(td);
    tr.after(det);
    tr.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    try {
      if (!lists.has(code)) {
        const res = await fetch(`lib/regions/${code}.json`);
        if (!res.ok) throw new Error(res.status);
        lists.set(code, await res.json());
      }
      const file = lists.get(code);
      const p = document.createElement('p');
      p.textContent = !r.show
        ? `Addresses in ${r.name} have no region line, so the field is hidden. ISO 3166-2 still lists ${r.iso} subdivisions; data-show="always" offers ${file.regions.length ? `these ${file.regions.length}` : 'them where a list exists'}.`
        : `${r.count} ${word(r.label).toLowerCase()} options, ${r.required ? 'required' : 'optional'}. Option values are ISO 3166-2 codes; data-format="short" gives the part after the dash.`;
      const ol = document.createElement('ol');
      for (const [c, name] of file.regions) {
        const li = document.createElement('li');
        const k = document.createElement('code');
        k.textContent = c;
        li.append(k, document.createTextNode(name));
        ol.append(li);
      }
      box.replaceChildren(p, ...(file.regions.length ? [ol] : []));
      history.replaceState?.(null, '', '#' + code.toLowerCase());
    } catch {
      box.textContent = `Could not load the list for ${r.name}.`;
    }
  }

  body.addEventListener('click', (e) => {
    const tr = e.target.closest('tr.c');
    if (tr) open(tr);
  });
  q.addEventListener('input', draw);
  $('cseg').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    filter = b.dataset.f;
    for (const x of $('cseg').children) x.setAttribute('aria-pressed', x === b);
    draw();
  });

  fetch('lib/countries.json')
    .then((r) => r.json())
    .then((list) => {
      rows = list;
      draw();
      const want = location.hash.slice(1).toUpperCase();
      const tr = want && body.querySelector(`tr[data-code="${CSS.escape(want)}"]`);
      if (tr) {
        open(tr);
        tr.scrollIntoView({ block: 'center' });
      }
    })
    .catch(() => (count.textContent = 'The country list could not be loaded.'));
}
