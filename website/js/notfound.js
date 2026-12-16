/* 404 page: an address that ends in a country code or name (/regionfield/jp, /regionfield/japan)
   probably meant that country, so the page offers it. */
{
  const last = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '')
    .replace(/\.html?$/i, '')
    .toLowerCase();
  const fold = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const root = document.querySelector('link[rel=icon]').getAttribute('href').replace('assets/icon.svg', '');
  if (last && last.length <= 60)
    fetch(root + 'lib/countries.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        const hit =
          rows.find((c) => c.code.toLowerCase() === last) ||
          rows.find((c) => fold(c.name).replace(/[^a-z]+/g, '-') === fold(last).replace(/[^a-z]+/g, '-'));
        if (!hit) return;
        const a = document.getElementById('guessa');
        a.textContent = hit.name;
        a.href = `${root}countries.html#${hit.code.toLowerCase()}`;
        document.getElementById('guess').hidden = false;
      })
      .catch(() => {});
}
