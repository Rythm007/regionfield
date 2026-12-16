/*
 * regionfield cursor: a ring with a dot inside it.
 *
 * Rules
 *  1. Only for a mouse or trackpad on a screen that can hover. Touch screens keep their
 *     normal behaviour, and nothing is added for them.
 *  2. The dot follows the pointer almost at once (DOT_LAG). The ring follows the dot with
 *     a soft delay (RING_LAG), so the pair feels alive.
 *  3. The dot never leaves the ring. When the pointer moves faster than the ring can
 *     follow, the dot rides the inside edge of the ring and pulls the ring along.
 *  4. Over anything clickable (links, buttons, selects, summaries, [data-cursor=hover]) the
 *     ring opens up; pressing the button tightens it. Over text you can type into, the ring
 *     and dot hide and the system text cursor comes back, so typing is never harder.
 *  5. Leaving the window hides both.
 *  6. With reduced motion there is no delay: the ring is centred on the dot.
 *  7. Keyboard focus rings are untouched: this only changes the pointer.
 * The look lives in css/cursor.css; the sizes below must match it.
 */
(function () {
  'use strict';
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  if (!fine.matches) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const CLICKABLE = 'a,button,select,summary,label[for],[role=tab],[data-cursor=hover]';
  const TYPING =
    'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]),textarea,[contenteditable=""],[contenteditable=true]';
  const DOT_LAG = 0.012,
    RING_LAG = 0.05,
    SIZE_LAG = 0.06; /* seconds, time constants of the easing */
  const DOT_R = 2.5,
    BORDER = 1.5; /* rule 3 */
  const RADIUS = { rest: 15, hover: 22, down: 12 };

  const root = document.documentElement;
  const ring = document.createElement('div'),
    dot = document.createElement('div');
  ring.className = 'rf-ring';
  dot.className = 'rf-dot';
  ring.setAttribute('aria-hidden', 'true');
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(ring, dot);
  root.classList.add('rf-cursor');

  let px = -100,
    py = -100; /* the pointer */
  let dx = -100,
    dy = -100; /* the dot */
  let rx = -100,
    ry = -100,
    r = RADIUS.rest,
    shown = -1; /* the ring and its radius */
  let hover = false,
    down = false,
    raf = 0,
    last = 0;

  const ease = (lag, dt) => (reduce.matches ? 1 : 1 - Math.exp(-dt / lag));
  const tick = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    const target = down ? RADIUS.down : hover ? RADIUS.hover : RADIUS.rest;
    r += (target - r) * ease(SIZE_LAG, dt);
    const kd = ease(DOT_LAG, dt),
      kr = ease(RING_LAG, dt);
    dx += (px - dx) * kd;
    dy += (py - dy) * kd;
    rx += (dx - rx) * kr;
    ry += (dy - ry) * kr;
    /* rule 3: keep the whole dot inside the ring's border */
    const room = Math.max(0, r - BORDER - DOT_R),
      ox = dx - rx,
      oy = dy - ry,
      off = Math.hypot(ox, oy);
    if (off > room) {
      rx = dx - (ox / off) * room;
      ry = dy - (oy / off) * room;
    }
    dot.style.transform = `translate3d(${dx}px,${dy}px,0)`;
    ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
    /* the size is only written while it changes */
    const size = Math.round(r * 20) / 10;
    if (size !== shown) {
      shown = size;
      ring.style.width = ring.style.height = `${size}px`;
      ring.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
    }
    const moving = Math.abs(px - dx) + Math.abs(py - dy) + Math.abs(dx - rx) + Math.abs(dy - ry) + Math.abs(target - r) > 0.05;
    raf = moving ? requestAnimationFrame(tick) : 0;
    if (!raf) last = 0;
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const update = (target) => {
    const el = target instanceof Element ? target : null;
    root.classList.toggle('rf-cursor-typing', !!el?.closest(TYPING));
    hover = !!el?.closest(CLICKABLE);
    root.classList.toggle('rf-cursor-hover', hover);
    kick();
  };

  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      px = e.clientX;
      py = e.clientY;
      if (!root.classList.contains('rf-cursor-in')) {
        dx = rx = px;
        dy = ry = py;
        root.classList.add('rf-cursor-in');
      }
      update(e.target);
    },
    { passive: true },
  );
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    down = true;
    root.classList.add('rf-cursor-down');
    kick();
  });
  addEventListener('pointerup', () => {
    down = false;
    root.classList.remove('rf-cursor-down');
    kick();
  });
  root.addEventListener('pointerleave', () => {
    down = false;
    root.classList.remove('rf-cursor-in', 'rf-cursor-down');
  });
  /* the element under a still pointer can change, for example when a menu opens */
  addEventListener('scroll', () => update(document.elementFromPoint(px, py)), { passive: true });
  fine.addEventListener('change', () => {
    if (fine.matches) return;
    root.classList.remove('rf-cursor', 'rf-cursor-in', 'rf-cursor-hover', 'rf-cursor-down', 'rf-cursor-typing');
    ring.remove();
    dot.remove();
  });

  /* where the dot and ring are, for the tests */
  window.__cursor = () => ({
    pointer: [px, py],
    dot: [dx, dy],
    ring: [rx, ry],
    radius: r,
    room: Math.max(0, r - BORDER - DOT_R),
  });
})();
