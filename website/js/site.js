/* Shared by every page: the background field, Copy buttons, printing and the small-screen menu.
   Page scripts run after this one and find the field on window.__field. */
{
  const data = window.RF_DATA || { wall: [] };

  /* background field: the rules are at the top of field.js */
  const canvas = document.getElementById('field');
  if (canvas && window.RegionField) window.__field = window.RegionField.create(canvas, data.wall);

  /* Copy buttons: <button data-copy="id"> copies the text of #id.
     The clipboard can be refused (sandboxed frames, old browsers), so the button says so. */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    const src = document.getElementById(b.dataset.copy);
    if (!src) return;
    const label = b.dataset.label || (b.dataset.label = b.textContent);
    try {
      await navigator.clipboard.writeText(src.textContent);
      b.textContent = 'Copied';
    } catch {
      const r = document.createRange();
      r.selectNodeContents(src);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      b.textContent = 'Selected, press Ctrl+C';
    }
    clearTimeout(b._t);
    b._t = setTimeout(() => (b.textContent = label), 1600);
  });

  /* printing: closed answers are opened for the printout and closed again after it */
  let opened = [];
  addEventListener('beforeprint', () => {
    opened = [...document.querySelectorAll('details:not([open]):not(.mnav)')];
    for (const d of opened) d.open = true;
  });
  addEventListener('afterprint', () => {
    for (const d of opened) d.open = false;
    opened = [];
  });

  /* small-screen menu: close on Escape or on a click outside it */
  const menu = document.querySelector('.mnav');
  if (menu) {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.open) {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
    document.addEventListener('click', (e) => {
      if (menu.open && !menu.contains(e.target)) menu.open = false;
    });
  }
}
