/* Docs: the install tabs. Arrow keys move between tabs, as a tab list should. */
{
  const list = document.getElementById('tabs');
  if (list) {
    const tabs = [...list.querySelectorAll('[role=tab]')];
    const pick = (b, focus) => {
      for (const t of tabs) {
        const on = t === b;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      }
      if (focus) b.focus();
    };
    list.addEventListener('click', (e) => {
      const b = e.target.closest('[role=tab]');
      if (b) pick(b);
    });
    list.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) pick(tabs[(i + step + tabs.length) % tabs.length], true);
    });
    pick(tabs[0]);
  }
}
