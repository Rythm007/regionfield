/* Home page: the monitor beside the story. A US checkout opened from Germany, Japan or Mexico,
   fixed by the regionfield button. The buyer always makes the choice: regionfield only supplies
   the list, the label and whether the field is required. Data comes from the package (data.js). */
{
  const C = window.RF_DATA.mon;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const word = (l) => l.charAt(0).toUpperCase() + l.slice(1);
  const light = (cc) => window.__field && window.__field.highlight(cc);

  const S = {
    DE: {
      street: 'Torstraße 12',
      city: '10119 Berlin',
      note: 'Region hidden: German addresses have none',
      err: 'Required, but Germany has no states',
      why: 'German addresses go street, postcode, city. There is no state to pick, so regionfield removes the field and sends nothing for it.',
    },
    JP: {
      street: '1-1 Marunouchi, Chiyoda',
      city: '100-0005 Tokyo',
      note: '47 prefectures in official order, required',
      err: 'Tokyo is not in this list',
      why: "The field is renamed Prefecture and lists all 47 in Japan's official order, so Tokyo is where a Japanese buyer looks for it.",
    },
    MX: {
      street: 'Av. Paseo de la Reforma 222',
      city: '06600 Ciudad de México',
      note: '32 states, optional: mail arrives without it',
      err: 'Ciudad de México is not in this list',
      why: 'The 32 Mexican states replace the US list, and the field becomes optional, because Mexican mail arrives without it.',
    },
  };

  const code = $('mcode'),
    fix = $('fix'),
    sel = $('min'),
    ok = $('mok'),
    err = $('merr'),
    pay = $('mpay');
  let country = 'DE',
    on = false,
    timer = 0;

  /* the list the form offers: the US list before regionfield, the country's own list after */
  const fill = (names, codes, placeholder) => {
    sel.replaceChildren(new Option(placeholder, ''), ...names.map((n, i) => new Option(n, codes[i])));
    sel.value = '';
  };
  const showErr = (text) => {
    err.hidden = !text;
    sel.classList.toggle('bad', !!text);
    if (text) {
      $('merrt').textContent = text;
      sel.setAttribute('aria-invalid', 'true');
    } else sel.removeAttribute('aria-invalid');
  };
  const shake = () => {
    sel.classList.remove('shake');
    void sel.offsetWidth;
    sel.classList.add('shake');
  };

  function render() {
    const c = C[country],
      s = S[country],
      us = C.US;
    $('mflag').textContent = c.name;
    $('mflag').hidden = !on;
    fix.hidden = on;
    $('mcountry').textContent = c.name;
    $('mstreet').textContent = s.street;
    $('mcity').textContent = s.city;
    code.classList.toggle('on', on);
    $('mnote').classList.toggle('on', on);
    $('mnotetext').textContent = s.note;
    ok.hidden = true;
    const reg = $('mreg'),
      tag = $('mtag');
    if (!on) {
      reg.classList.remove('gone');
      $('mlabel').textContent = 'State';
      tag.className = 'req';
      tag.textContent = 'Required';
      fill(us.regions, us.rc, 'Choose a state');
      sel.className = 'in sel';
      sel.disabled = false;
      showErr(s.err);
      light(null);
    } else {
      light(country);
      sel.className = 'in sel good';
      showErr('');
      if (!c.show) {
        reg.classList.add('gone');
        sel.disabled = true; /* a hidden field is neither submitted nor validated */
      } else {
        reg.classList.remove('gone');
        sel.disabled = false;
        $('mlabel').textContent = word(c.label);
        tag.className = c.required ? 'req' : 'opt';
        tag.textContent = c.required ? 'Required' : 'Optional';
        fill(c.regions, c.rc, `Choose a ${c.label}`);
      }
    }
    $('capt').textContent = on
      ? `Fixed. ${s.why} The buyer still makes the choice: regionfield only supplies the right list. Pick one and place the order.`
      : `A checkout built for the US, opened from ${c.name}. The State list holds US states only, so the order cannot go through. Press the square regionfield button in the corner of the form.`;
    $('toggle2').hidden = !on;
  }

  /* place order: the same rules a real form would apply */
  pay.addEventListener('click', () => {
    const c = C[country],
      s = S[country];
    ok.hidden = true;
    if (!on) {
      const v = sel.value;
      showErr(v ? `${sel.selectedOptions[0].textContent} is in the US, not in ${c.name}` : s.err);
      shake();
      return;
    }
    if (!c.show) {
      $('moktext').textContent = `Ships to ${s.city}, ${c.name}. No region needed.`;
      ok.hidden = false;
      return;
    }
    if (!sel.value && c.required) {
      showErr(`Choose a ${c.label}`);
      shake();
      sel.focus();
      return;
    }
    showErr('');
    const where = sel.value
      ? `${sel.selectedOptions[0].textContent}, ${c.name} (${sel.value})`
      : `${c.name}, no ${c.label} given`;
    $('moktext').textContent = `Ships to ${where}.`;
    ok.hidden = false;
  });
  sel.addEventListener('change', () => {
    ok.hidden = true;
    if (on && sel.value) showErr('');
  });

  const reset = () => {
    clearTimeout(timer);
    on = false;
    render();
  };
  fix.addEventListener('click', () => {
    if (on) return;
    clearTimeout(timer);
    fix.classList.add('hit');
    timer = setTimeout(
      () => {
        fix.classList.remove('hit');
        on = true;
        render();
      },
      reduce ? 0 : 220,
    );
  });
  $('toggle2').addEventListener('click', reset);

  /* the story steps pick the country as they reach the middle of the screen */
  const steps = [...document.querySelectorAll('.step')];
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        steps.forEach((s) => s.classList.toggle('act', s === e.target));
        const c = e.target.dataset.c;
        if (c !== country) {
          country = c;
          reset();
        }
      }
    },
    { rootMargin: '-45% 0px -45% 0px' },
  );
  steps.forEach((s) => io.observe(s));
  render();
}
