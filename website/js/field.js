/*
 * regionfield background field, version 2
 *
 * Real ISO 3166-2 codes live in the first section of the home page, the element marked
 * data-field-codes. When that section ends, the codes turn into stars. Below it, and on
 * every other page, the sky holds constellations: shapes from the world of addresses
 * (a map pin, an envelope, a parcel, a globe, Italy, Japan...) and a few that mean
 * nothing at all, with single stars scattered between them.
 *
 * Rules
 *  1. Codes. A dense swarm fills the free space of the code section, laid out on a
 *     jittered, staggered grid so the cover is even. Codes never touch: every pair keeps a
 *     gap of GAP_X by GAP_Y pixels, enforced on every frame.
 *  2. Motion. Each code wanders on a path of its own. Its turn rate drifts at random, so
 *     its heading curves one way, then the other; its speed drifts between SPEED_MIN and
 *     SPEED_MAX pixels a second; a soft pull bends it back when it strays more than HOME
 *     pixels, which keeps the cover even. No two codes move alike, and where one goes next
 *     cannot be guessed.
 *  3. Text. Codes and stars never sit behind text, except large bold display type
 *     (font-weight THIN_WEIGHT or more and LARGE_TEXT pixels or more). Controls, tables,
 *     code blocks, forms, images, anything with a solid background and anything marked
 *     data-field-avoid count as a whole. To a code these areas are walls: it slides along
 *     them and turns away. Sticky parts (data-field-pinned) move with the screen, so they
 *     are measured on every frame, and a code under one is hidden until it is uncovered.
 *  4. Pointer. Codes and stars keep a small gap around the pointer's ring. They step aside
 *     at walking pace, never faster than FLEE pixels a second, and drift back afterwards.
 *  5. Transition. When the end of the code section rises above TRIGGER of the screen
 *     height, the codes turn into stars in one of five ways (option transition):
 *       merge   neighbours slide together and become one star where they meet
 *       gather  codes shrink to sparks that fly into the first constellation below
 *       sweep   a line of light climbs the section and flips each code into a star
 *       type    each code is deleted letter by letter, the last letter becomes a star
 *       burst   each code breaks into its letters, which fall back together as a star
 *     It always plays over TRANS seconds and never stops half way; scrolling back plays
 *     it backwards. Codes start at staggered moments, so the change ripples.
 *  6. Sky. Constellations are placed where nothing else is, never over text, controls,
 *     tables or cards, alternating sides down the page. Each draws itself in when it first
 *     comes into view: stars light up in order, then the lines between them. Stars
 *     twinkle and every shape drifts a little. When the page changes under one, it fades
 *     out and finds a new place.
 *  7. Scroll. Everything is fixed to the page, so scrolling never slides a code or a star
 *     over the text; only their own motion moves them.
 *  8. Reduced motion. No wandering, drifting, twinkling or pointer nudges; transitions
 *     and constellations appear at once.
 */
(function () {
  'use strict';

  const SLOT_X = 58,
    SLOT_Y = 22,
    FILL = 0.92; /* rule 1 */
  const GAP_X = 9,
    GAP_Y = 7,
    CODE_H = 11; /* rule 1 */
  const THIN_WEIGHT = 600,
    LARGE_TEXT = 24,
    PAD = 6; /* rule 3 */
  const SPEED_MIN = 3,
    SPEED_MAX = 12,
    HOME = 34; /* rule 2 */
  const RING = 15,
    CLEAR = 9,
    FLEE = 42; /* rule 4 */
  const TRANS = 2.4,
    TRIGGER = 0.62,
    STAGGER = 0.42; /* rule 5 */
  const FONT_PX = 11,
    FONT = `500 ${FONT_PX}px "IBM Plex Mono", ui-monospace, monospace`;
  const BUCKET = 64,
    CELL = 16,
    MARGIN = 120;
  const MODES = ['merge', 'gather', 'sweep', 'type', 'burst'];
  const BLOCK = 'a,button,input,select,textarea,summary,table,pre,form,fieldset,img,video,svg,iframe,[data-field-avoid]';
  const SKIP = 'script,style,noscript,template,canvas,[aria-hidden="true"],[data-field-ignore],[data-field-pinned]';
  const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

  /* ---------- small helpers ---------- */
  /* the alpha of a computed colour: rgb(...) is opaque, rgba(..., a) and color(... / a) carry it */
  const alphaOf = (color) => {
    if (!color || color === 'transparent') return 0;
    const m = color.match(/[,/]\s*([\d.]+%?)\s*\)$/);
    if (!m) return 1;
    return m[1].endsWith('%') ? parseFloat(m[1]) / 100 : +m[1];
  };
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  /* a small seeded generator, so a page always gets the same pattern */
  const mulberry = (a) => () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const seedOf = (text) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  };

  /* ---------- rule 6: the constellations, each in its own unit box ----------
     stars: [x, y, brightness 0..1]; edges: pairs of star indexes */
  const ring = (n, cx, cy, r, b) =>
    Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * r, b]);
  const loop = (from, n) => Array.from({ length: n }, (_, i) => [from + i, from + ((i + 1) % n)]);
  const chain = (ids) => ids.slice(1).map((id, i) => [ids[i], id]);
  const SHAPES = {
    pin: {
      stars: [
        [0.5, 1, 1],
        [0.24, 0.66, 0.55],
        [0.1, 0.4, 0.7],
        [0.2, 0.14, 0.55],
        [0.5, 0, 0.9],
        [0.8, 0.14, 0.55],
        [0.9, 0.4, 0.7],
        [0.76, 0.66, 0.55],
        [0.5, 0.24, 0.45],
        [0.64, 0.37, 0.4],
        [0.5, 0.5, 0.45],
        [0.36, 0.37, 0.4],
      ],
      edges: [...loop(0, 8), ...loop(8, 4).map(([a, b]) => [a, b])],
    },
    envelope: {
      stars: [
        [0, 0, 0.8],
        [1, 0, 0.8],
        [1, 0.64, 0.7],
        [0, 0.64, 0.7],
        [0.5, 0.38, 1],
        [0.3, 0.5, 0.3],
        [0.7, 0.5, 0.3],
      ],
      edges: [...loop(0, 4), [0, 4], [4, 1], [3, 5], [2, 6]],
    },
    parcel: {
      stars: [
        [0, 0.32, 0.7],
        [0.64, 0.32, 0.9],
        [0.64, 1, 0.7],
        [0, 1, 0.6],
        [0.32, 0, 0.6],
        [1, 0, 0.7],
        [1, 0.68, 0.6],
        [0.16, 0.16, 0.35],
        [0.82, 0.16, 0.35],
      ],
      edges: [...loop(0, 4), [0, 4], [4, 5], [5, 1], [5, 6], [6, 2], [7, 8]],
    },
    globe: (() => {
      const stars = ring(12, 0.5, 0.5, 0.5, 0.55);
      stars[0][2] = stars[3][2] = stars[6][2] = stars[9][2] = 0.85;
      stars.push([0.5, 0.5, 0.6], [0.69, 0.18, 0.35], [0.75, 0.5, 0.4], [0.69, 0.82, 0.35]);
      return { stars, edges: [...loop(0, 12), [6, 12], [12, 0], ...chain([9, 13, 14, 15, 3])] };
    })(),
    house: {
      stars: [
        [0.5, 0, 1],
        [0.06, 0.42, 0.6],
        [0.94, 0.42, 0.6],
        [0.06, 1, 0.7],
        [0.94, 1, 0.7],
        [0.4, 1, 0.35],
        [0.4, 0.68, 0.4],
        [0.6, 0.68, 0.4],
        [0.6, 1, 0.35],
      ],
      edges: [[0, 1], [0, 2], [1, 2], [1, 3], [3, 4], [4, 2], ...chain([5, 6, 7, 8])],
    },
    check: {
      stars: [
        [0, 0.55, 0.7],
        [0.18, 0.74, 0.45],
        [0.36, 0.92, 0.9],
        [0.62, 0.56, 0.55],
        [1, 0.08, 1],
      ],
      edges: chain([0, 1, 2, 3, 4]),
    },
    plane: {
      stars: [
        [0, 0.42, 0.7],
        [1, 0, 1],
        [0.4, 0.6, 0.55],
        [0.52, 1, 0.6],
        [0.16, 0.82, 0.25],
        [0.06, 0.95, 0.2],
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 0],
        [2, 3],
        [3, 1],
      ],
    },
    compass: {
      stars: [
        [0.5, 0, 1],
        [0.6, 0.4, 0.35],
        [1, 0.5, 0.75],
        [0.6, 0.6, 0.35],
        [0.5, 1, 0.75],
        [0.4, 0.6, 0.35],
        [0, 0.5, 0.75],
        [0.4, 0.4, 0.35],
        [0.5, 0.5, 0.55],
      ],
      edges: [...loop(0, 8), [0, 8], [8, 4]],
    },
    stamp: (() => {
      const stars = [];
      for (let i = 0; i <= 4; i++) stars.push([i / 4, 0, 0.3], [i / 4, 1, 0.3]);
      for (let i = 1; i <= 4; i++) stars.push([0, i / 5, 0.3], [1, i / 5, 0.3]);
      const k = stars.length;
      stars.push([0.2, 0.18, 0.55], [0.8, 0.18, 0.55], [0.8, 0.82, 0.55], [0.2, 0.82, 0.55], [0.5, 0.5, 1]);
      return { stars, edges: loop(k, 4), aspect: 0.78 };
    })(),
    italy: {
      stars: [
        [0.12, 0.02, 0.6],
        [0.42, 0, 0.5],
        [0.6, 0.06, 0.6],
        [0.52, 0.18, 0.7],
        [0.58, 0.33, 0.5],
        [0.74, 0.48, 0.6],
        [0.98, 0.64, 0.8],
        [0.84, 0.66, 0.4],
        [0.8, 0.8, 0.5],
        [0.7, 0.86, 0.7],
        [0.66, 0.74, 0.4],
        [0.5, 0.58, 0.6],
        [0.34, 0.44, 0.9],
        [0.2, 0.18, 0.6],
        [0.56, 0.9, 0.5],
        [0.72, 0.9, 0.5],
        [0.66, 1, 0.45],
        [0.1, 0.5, 0.4],
        [0.16, 0.5, 0.35],
        [0.16, 0.68, 0.4],
        [0.09, 0.66, 0.35],
      ],
      edges: [...loop(0, 14), ...loop(14, 3), ...loop(17, 4)],
    },
    japan: {
      stars: [
        [0.86, 0, 0.6],
        [1, 0.1, 0.5],
        [0.9, 0.2, 0.6],
        [0.8, 0.1, 0.4],
        [0.82, 0.27, 0.6],
        [0.78, 0.42, 0.7],
        [0.66, 0.56, 1],
        [0.5, 0.64, 0.6],
        [0.34, 0.7, 0.6],
        [0.22, 0.74, 0.5],
        [0.33, 0.8, 0.4],
        [0.42, 0.78, 0.35],
        [0.14, 0.8, 0.5],
        [0.2, 0.92, 0.45],
        [0.1, 0.98, 0.5],
      ],
      edges: [...loop(0, 4), ...chain([4, 5, 6, 7, 8, 9]), [10, 11], ...loop(12, 3)],
    },
    mark: {
      /* the regionfield logo: R with its leg cut, the rising curve and the pin */
      stars: [
        [0, 1, 0.7],
        [0, 0, 0.6],
        [0.35, 0.1, 0.5],
        [0.54, 0.29, 0.6],
        [0.35, 0.48, 0.5],
        [0, 0.48, 0.35],
        [0.42, 0.69, 0.55],
        [0.56, 0.88, 0.45],
        [0.76, 0.9, 0.5],
        [0.85, 0.67, 0.5],
        [0.82, 0.51, 0.45],
        [0.86, 0.1, 1],
        [0.86, 0.39, 0.6],
      ],
      edges: [[0, 1], ...chain([1, 2, 3, 4, 5]), ...chain([4, 6, 7, 8, 9, 10]), [11, 12]],
    },
  };
  const MEANINGFUL = ['envelope', 'parcel', 'globe', 'italy', 'house', 'japan', 'compass', 'plane', 'stamp', 'check', 'mark'];

  /* a shape that means nothing: a few random stars joined by their shortest tree */
  function randomShape(rand) {
    const n = 5 + Math.floor(rand() * 4);
    const stars = Array.from({ length: n }, () => [rand(), rand() * 0.8, 0.3 + rand() * 0.6]);
    const edges = [],
      inTree = [0];
    while (inTree.length < n) {
      let best = null;
      for (const a of inTree)
        for (let b = 0; b < n; b++) {
          if (inTree.includes(b)) continue;
          const d = Math.hypot(stars[a][0] - stars[b][0], stars[a][1] - stars[b][1]);
          if (!best || d < best[2]) best = [a, b, d];
        }
      edges.push([best[0], best[1]]);
      inTree.push(best[1]);
    }
    return { stars, edges, random: true };
  }

  function create(canvas, allCodes, options = {}) {
    /* short codes such as ES-S read as fragments behind text, so only codes with a
       two-character or longer region part are used */
    const codeList = (allCodes || []).filter((c) => /^[A-Z]{2}-[A-Z0-9]{2,3}$/.test(c));
    const ctx = canvas.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const seed = seedOf(location.pathname + (options.seed || ''));
    let mode = MODES.includes(options.transition) ? options.transition : 'gather';
    let W = 0,
      H = 0,
      dpr = 1,
      docH = 0;
    let codes = [],
      active = [],
      sky = [],
      dust = [],
      landing = null;
    let zones = [],
      buckets = new Map(),
      pinnedEls = [],
      pinned = [];
    let band = null,
      bandEl = null,
      m = 0,
      want = 0,
      hot = null;
    let mx = -1e4,
      my = -1e4,
      drawn = [],
      frames = 0;
    let ink = 'rgba(29,27,24,.34)',
      star = 'rgba(79,78,46,.62)',
      hotInk = 'rgba(79,78,46,.9)',
      line = 'rgba(79,78,46,.3)';
    let starImg = null,
      adv = 6.6;
    const noise = mulberry(seed ^ 0x2545f491);
    const gauss = () => {
      const u = noise() || 1e-9,
        v = noise();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };

    const readColors = () => {
      const probe = document.createElement('span');
      probe.style.cssText = 'position:absolute;visibility:hidden';
      document.body.append(probe);
      /* a colour the page does not set falls back to the one given here */
      const read = (name, fallback) => {
        probe.style.color = `var(${name}, ${fallback})`;
        return getComputedStyle(probe).color;
      };
      ink = read('--field-ink', ink);
      star = read('--field-star', star);
      hotInk = read('--field-hot', hotInk);
      line = read('--field-line', line);
      probe.remove();
    };

    /* the width of one monospace letter, and the star image, drawn once per size and colour */
    const prepare = () => {
      ctx.font = FONT;
      adv = ctx.measureText('M').width || 6.6;
      /* the star: a soft glow, a bright core and four faint rays; drawn 4r wide for radius r */
      const S = Math.ceil(40 * dpr),
        c = S / 2;
      starImg = document.createElement('canvas');
      starImg.width = starImg.height = S;
      const g = starImg.getContext('2d');
      g.fillStyle = star;
      for (let i = 0; i < 8; i++) {
        g.globalAlpha = 0.07;
        g.beginPath();
        g.arc(c, c, c * (0.18 + (i / 8) * 0.62), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 0.5;
      for (const [w, h] of [
        [c * 1.9, S * 0.03],
        [S * 0.03, c * 1.9],
      ])
        g.fillRect(c - w / 2, c - h / 2, w, h);
      g.globalAlpha = 1;
      g.beginPath();
      g.arc(c, c, c * 0.22, 0, Math.PI * 2);
      g.fill();
    };

    /* ---------- rule 3: what codes and stars must keep away from ---------- */
    const addZone = (rect, sx, sy) => {
      if (rect.width < 1 || rect.height < 1) return;
      const z = { l: rect.left + sx - PAD, r: rect.right + sx + PAD, t: rect.top + sy - PAD, b: rect.bottom + sy + PAD };
      zones.push(z);
      for (let k = Math.floor(z.t / BUCKET); k <= Math.floor(z.b / BUCKET); k++) {
        let list = buckets.get(k);
        if (!list) buckets.set(k, (list = []));
        list.push(z);
      }
    };
    const collectZones = () => {
      zones = [];
      buckets = new Map();
      const sx = scrollX,
        sy = scrollY,
        styles = new Map();
      const style = (el) => {
        let cs = styles.get(el);
        if (!cs) styles.set(el, (cs = getComputedStyle(el)));
        return cs;
      };
      const texts = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          if (n.nodeType === 3) return n.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
          if (n.matches(SKIP)) return NodeFilter.FILTER_REJECT;
          const cs = style(n);
          if (cs.display === 'none') return NodeFilter.FILTER_REJECT;
          if (n.matches(BLOCK)) {
            if (cs.visibility !== 'hidden') addZone(n.getBoundingClientRect(), sx, sy);
            return NodeFilter.FILTER_REJECT;
          }
          if (cs.visibility === 'hidden') return NodeFilter.FILTER_SKIP;
          if (alphaOf(cs.backgroundColor) > 0.5 || cs.backgroundImage !== 'none') {
            addZone(n.getBoundingClientRect(), sx, sy);
            return NodeFilter.FILTER_REJECT;
          }
          /* drawn lines (borders) and list bullets count as text */
          const lined = SIDES.filter(
            (side) =>
              parseFloat(cs[`border${side}Width`]) > 0 &&
              cs[`border${side}Style`] !== 'none' &&
              alphaOf(cs[`border${side}Color`]) > 0.05,
          );
          const list = n.tagName === 'UL' || n.tagName === 'OL';
          if (lined.length || list) {
            const r = n.getBoundingClientRect();
            for (const side of lined) {
              const w = parseFloat(cs[`border${side}Width`]);
              addZone(
                side === 'Top'
                  ? { left: r.left, right: r.right, top: r.top, bottom: r.top + w, width: r.width, height: w }
                  : side === 'Bottom'
                    ? { left: r.left, right: r.right, top: r.bottom - w, bottom: r.bottom, width: r.width, height: w }
                    : side === 'Left'
                      ? { left: r.left, right: r.left + w, top: r.top, bottom: r.bottom, width: w, height: r.height }
                      : { left: r.right - w, right: r.right, top: r.top, bottom: r.bottom, width: w, height: r.height },
                sx,
                sy,
              );
            }
            const pad = list ? parseFloat(cs.paddingLeft) : 0;
            if (pad > 0)
              addZone({ left: r.left, right: r.left + pad, top: r.top, bottom: r.bottom, width: pad, height: r.height }, sx, sy);
          }
          return NodeFilter.FILTER_SKIP;
        },
      });
      for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n);
      const range = document.createRange();
      for (const n of texts) {
        const cs = style(n.parentElement);
        if (cs.visibility === 'hidden' || (+cs.fontWeight >= THIN_WEIGHT && parseFloat(cs.fontSize) >= LARGE_TEXT)) continue;
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) addZone(r, sx, sy);
      }
      pinnedEls = [...document.querySelectorAll('[data-field-pinned]')];
    };
    /* page coordinates */
    const blockedBox = (l, r, t, b) => {
      for (let k = Math.floor(t / BUCKET); k <= Math.floor(b / BUCKET); k++) {
        const list = buckets.get(k);
        if (list) for (const z of list) if (l < z.r && r > z.l && t < z.b && b > z.t) return true;
      }
      return false;
    };
    /* screen coordinates */
    const underPinned = (l, r, t, b) => {
      for (const z of pinned) if (l < z.r && r > z.l && t < z.b && b > z.t) return true;
      return false;
    };

    /* ---------- rule 1: the codes ---------- */
    const layoutCodes = () => {
      codes = [];
      bandEl = document.querySelector('[data-field-codes]');
      if (!bandEl || !codeList.length) {
        band = null;
        return;
      }
      const r = bandEl.getBoundingClientRect();
      band = { top: r.top + scrollY, bottom: r.bottom + scrollY };
      const rand = mulberry(seed ^ 0x9e3779b9);
      const pool = codeList.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const rows = Math.floor((band.bottom - band.top) / SLOT_Y);
      const cols = Math.max(1, Math.floor(W / SLOT_X));
      const offX = (W - cols * SLOT_X) / 2 + SLOT_X / 2;
      let k = 0;
      for (let row = 0; row < rows; row++)
        for (let col = 0; col < cols + 1; col++) {
          if (rand() > FILL) continue;
          const text = pool[k % pool.length];
          const w = text.length * adv;
          const x = offX + col * SLOT_X - (row % 2 ? SLOT_X / 2 : 0) + (rand() - 0.5) * 12;
          const y = band.top + SLOT_Y / 2 + row * SLOT_Y + (rand() - 0.5) * 5;
          if (x - w / 2 < 6 || x + w / 2 > W - 6 || y + CODE_H / 2 > band.bottom - 4) continue;
          if (blockedBox(x - w / 2 - 2, x + w / 2 + 2, y - CODE_H / 2 - 2, y + CODE_H / 2 + 2)) continue;
          k++;
          const sp = SPEED_MIN + rand() * (SPEED_MAX - SPEED_MIN);
          codes.push({
            id: codes.length,
            text,
            cc: text.slice(0, 2),
            w,
            x,
            y,
            hx: x,
            hy: y,
            vx: 0,
            vy: 0,
            th: rand() * Math.PI * 2,
            om: (rand() - 0.5) * 2,
            sp,
            sp0: sp,
            va: 1,
            d: rand() * STAGGER,
            bend: (rand() - 0.5) * 0.6,
            spin: rand() * Math.PI * 2,
            sr: 2 + rand() * 1.4,
            sa: 0.55 + rand() * 0.35,
            mate: -1,
            lead: false,
            target: -1,
            deep: false,
          });
        }
      assign();
    };

    /* per-mode wiring: merge pairs neighbours, gather picks the codes that fly into the
       first constellation below the section */
    const assign = () => {
      for (const c of codes) {
        c.mate = -1;
        c.lead = false;
        c.target = -1;
      }
      if (mode === 'merge') {
        /* codes are in row order, so a code's right-hand neighbour comes right after it */
        for (let i = 0; i < codes.length; i++) {
          const a = codes[i];
          if (a.mate >= 0) continue;
          for (let j = i + 1; j < Math.min(codes.length, i + 4); j++) {
            const b = codes[j];
            if (b.mate >= 0 || Math.abs(b.y - a.y) > SLOT_Y * 0.5 || b.x - a.x > SLOT_X * 1.9) continue;
            a.mate = j;
            b.mate = i;
            a.lead = true;
            b.d = a.d;
            break;
          }
        }
      }
      if (mode === 'gather' && landing && band) {
        const near = codes.filter((c) => c.y > band.bottom - H * 1.25);
        const taken = new Set();
        for (let pass = 0; pass < 5; pass++)
          landing.stars.forEach((st, j) => {
            let best = -1,
              bd = Infinity;
            near.forEach((c, i) => {
              if (taken.has(i)) return;
              const d = Math.abs(c.x - st.x) + Math.abs(c.y - st.y) * 0.3;
              if (d < bd) {
                bd = d;
                best = i;
              }
            });
            if (best >= 0) {
              taken.add(best);
              near[best].target = j;
            }
          });
      }
    };

    /* ---------- rule 6: the sky ---------- */
    const layoutSky = (keep = []) => {
      docH = Math.max(document.documentElement.scrollHeight, H);
      const cols = Math.ceil(W / CELL),
        rows = Math.ceil(docH / CELL);
      const occ = new Uint8Array(cols * rows);
      const mark = (l, t, r, b) => {
        const x0 = Math.max(0, Math.floor(l / CELL)),
          x1 = Math.min(cols - 1, Math.floor(r / CELL));
        const y0 = Math.max(0, Math.floor(t / CELL)),
          y1 = Math.min(rows - 1, Math.floor(b / CELL));
        for (let y = y0; y <= y1; y++) occ.fill(1, y * cols + x0, y * cols + x1 + 1);
      };
      for (const z of zones) mark(z.l, z.t, z.r, z.b);
      const head = document.querySelector('[data-field-pinned]');
      const headH = head && head.getBoundingClientRect().top < 2 ? head.getBoundingClientRect().height : 0;
      mark(0, 0, W, headH + 20);
      if (band) mark(0, band.top - 12, W, band.bottom + 12);
      for (const c of keep) mark(c.l - CELL, c.t - CELL, c.l + c.w + CELL, c.t + c.h + CELL);
      const sat = new Int32Array((cols + 1) * (rows + 1));
      for (let y = 0; y < rows; y++) {
        let run = 0;
        const o = (y + 1) * (cols + 1),
          p = y * (cols + 1);
        for (let x = 0; x < cols; x++) {
          run += occ[y * cols + x];
          sat[o + x + 1] = sat[p + x + 1] + run;
        }
      }
      const busy = (x, y, w, h) =>
        sat[(y + h) * (cols + 1) + x + w] - sat[y * (cols + 1) + x + w] - sat[(y + h) * (cols + 1) + x] + sat[y * (cols + 1) + x];
      const rand = mulberry(seed ^ 0x51f15e);
      const base = Math.max(90, Math.min(170, W * 0.12));
      const placed = keep.slice();
      const clash = (l, t, w, h) =>
        placed.some((c) => l < c.l + c.w + 40 && l + w + 40 > c.l && t < c.t + c.h + 60 && t + h + 60 > c.t);
      /* meaningful shapes in a shuffled order, with one that means nothing every few */
      const names = MEANINGFUL.slice();
      for (let i = names.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [names[i], names[j]] = [names[j], names[i]];
      }
      /* shapes already in the sky are not drawn twice */
      const have = new Set(keep.map((c) => c.name));
      const order = band && !have.has('pin') ? ['pin'] : [];
      names
        .filter((n) => !have.has(n))
        .forEach((n, i) => {
          order.push(n);
          if (i % 3 === 1) order.push('*');
        });
      const fresh = [];
      let y = band ? band.bottom + 16 : headH + 40,
        side = band ? 1 : 0,
        i = 0,
        misses = 0;
      while (y < docH - 120 && misses < 8 && i < 60) {
        const name = order[i % order.length];
        const shape = name === '*' ? randomShape(rand) : SHAPES[name];
        i++;
        let spot = null;
        for (const scale of [1, 0.8, 0.62]) {
          const xs = shape.stars.map((s) => s[0]),
            ys = shape.stars.map((s) => s[1]);
          const sw = Math.max(...xs) - Math.min(...xs) || 1,
            sh = Math.max(...ys) - Math.min(...ys) || 1;
          const aspect = shape.aspect || sw / sh;
          const size = base * scale;
          const w = aspect >= 1 ? size : size * aspect,
            h = aspect >= 1 ? size / aspect : size;
          const cw = Math.ceil(w / CELL) + 2,
            ch = Math.ceil(h / CELL) + 2;
          const r0 = Math.floor(y / CELL),
            r1 = Math.min(rows - ch, r0 + Math.ceil(900 / CELL));
          search: for (let r = r0; r <= r1; r += 2) {
            /* two cells from either edge of the screen */
            const span = cols - cw - 4;
            for (let q = 0; q <= span; q += 2) {
              const c = 2 + (side ? span - q : q);
              if (busy(c, r, cw, ch) || clash((c + 1) * CELL, (r + 1) * CELL, w, h)) continue;
              spot = { l: (c + 1) * CELL, t: (r + 1) * CELL, w, h, shape, minX: Math.min(...xs), minY: Math.min(...ys), sw, sh };
              break search;
            }
          }
          if (spot) break;
        }
        if (!spot) {
          misses++;
          y += 500;
          continue;
        }
        misses = 0;
        side ^= 1;
        const con = makeConstellation(spot, name === '*' ? 'random' : name, rand);
        placed.push(con);
        fresh.push(con);
        y = spot.t + spot.h + 140 + rand() * 260;
      }
      /* single stars in what is left, away from the shapes */
      dust = [];
      const want = Math.min(180, Math.round((cols * rows * CELL * CELL) / 52000));
      for (let n = 0, tries = 0; n < want && tries < want * 12; tries++) {
        const c = Math.floor(rand() * (cols - 2)),
          r = Math.floor(rand() * (rows - 2));
        if (busy(c, r, 2, 2)) continue;
        const x = (c + 1) * CELL,
          yy = (r + 1) * CELL;
        if (placed.some((p) => x > p.l - 30 && x < p.l + p.w + 30 && yy > p.t - 30 && yy < p.t + p.h + 30)) continue;
        dust.push({
          x,
          y: yy,
          r: 1.3 + rand() * 1.3,
          a: 0.2 + rand() * 0.32,
          ph: rand() * 7,
          w: 0.5 + rand() * 1.4,
          dx: 0,
          dy: 0,
          gone: false,
        });
        n++;
      }
      return placed;
    };
    const makeConstellation = (spot, name, rand) => {
      const { shape, l, t, w, h, minX, minY, sw, sh } = spot;
      return {
        name,
        l,
        t,
        w,
        h,
        rev: 0,
        seen: false,
        fade: 1,
        gone: false,
        ph: rand() * 7,
        edges: shape.edges,
        stars: shape.stars.map(([x, y, b]) => ({
          x: l + ((x - minX) / sw) * w,
          y: t + ((y - minY) / sh) * h,
          r: 1.5 + b * 2.9,
          a: 0.42 + b * 0.5,
          ph: rand() * 7,
          w: 0.6 + rand() * 1.3,
          dx: 0,
          dy: 0,
        })),
      };
    };
    const placeSky = () => {
      sky = layoutSky();
      landing = band ? sky.find((c) => c.name === 'pin') || null : null;
      if (landing) landing.landing = true;
    };
    /* the page changed under some constellations: let them go and find new places */
    const checkSky = () => {
      let moved = false;
      for (const c of sky) if (!c.gone && blockedBox(c.l, c.l + c.w, c.t, c.t + c.h)) ((c.gone = true), (moved = true));
      for (const d of dust) d.gone = blockedBox(d.x - 3, d.x + 3, d.y - 3, d.y + 3);
      if (!moved) return;
      clearTimeout(skyTimer);
      skyTimer = setTimeout(() => {
        const keep = sky.filter((c) => !c.gone);
        const fresh = layoutSky(keep).filter((c) => !keep.includes(c));
        sky = keep.concat(fresh);
        landing = band ? sky.find((c) => c.name === 'pin') || null : null;
        if (landing) landing.landing = true;
        assign();
      }, 700);
    };
    let skyTimer = 0;

    /* ---------- drawing primitives ---------- */
    const drawStar = (x, y, r, a) => {
      if (a <= 0.01 || r <= 0.1) return;
      ctx.globalAlpha = a;
      ctx.drawImage(starImg, x - r * 2, y - r * 2, r * 4, r * 4);
    };
    /* text centred on (cx, cy); scaleY squashes it (sweep) */
    const drawText = (text, cx, cy, a, isHot, scaleY = 1, left = false) => {
      if (a <= 0.01 || scaleY <= 0.02) return;
      ctx.globalAlpha = a;
      /* one call per code; the browser keeps the glyphs ready, so hundreds cost little */
      ctx.fillStyle = isHot ? hotInk : ink;
      ctx.textAlign = left ? 'left' : 'center';
      if (scaleY === 1) ctx.fillText(text, cx, cy);
      else {
        ctx.setTransform(dpr, 0, 0, dpr * scaleY, cx * dpr, cy * dpr);
        ctx.fillText(text, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    const drawGlyph = (ch, cx, cy, a, isHot) => drawText(ch, cx, cy, a, isHot);

    /* ---------- rule 2 + 4: wandering, pointer and walls ---------- */
    const grid = new Map();
    const separate = () => {
      grid.clear();
      for (let i = 0; i < active.length; i++) {
        const c = active[i],
          key = Math.floor(c.x / 64) + Math.floor(c.y / 32) * 4096;
        const list = grid.get(key);
        if (list) list.push(i);
        else grid.set(key, [i]);
      }
      for (let i = 0; i < active.length; i++) {
        const a = active[i],
          gx = Math.floor(a.x / 64),
          gy = Math.floor(a.y / 32);
        for (let oy = -1; oy <= 1; oy++)
          for (let ox = -1; ox <= 1; ox++) {
            const list = grid.get(gx + ox + (gy + oy) * 4096);
            if (!list) continue;
            for (const j of list) {
              if (j <= i) continue;
              const b = active[j];
              const dx = b.x - a.x,
                dy = b.y - a.y;
              const px = (a.w + b.w) / 2 + GAP_X - Math.abs(dx),
                py = CODE_H + GAP_Y - Math.abs(dy);
              if (px <= 0 || py <= 0) continue;
              /* each takes half of the push, except near the pointer, where the code being
                 pushed away by it does not get pushed back under it */
              const ua = 1 - (a.pz || 0),
                ub = 1 - (b.pz || 0),
                sa = ua / (ua + ub + 1e-9),
                sb = 1 - sa;
              if (px < py) {
                const s = (dx < 0 ? -1 : 1) * (px + 0.1);
                a.x -= s * sa;
                b.x += s * sb;
                const rv = b.vx - a.vx;
                if (rv * dx < 0) ((a.vx += rv / 2), (b.vx -= rv / 2));
              } else {
                const s = (dy < 0 ? -1 : 1) * (py + 0.1);
                a.y -= s * sa;
                b.y += s * sb;
                const rv = b.vy - a.vy;
                if (rv * dy < 0) ((a.vy += rv / 2), (b.vy -= rv / 2));
              }
            }
          }
      }
    };
    const walls = (c) => {
      c.deep = false;
      for (let pass = 0; pass < 2; pass++) {
        const l = c.x - c.w / 2 - 2,
          r = c.x + c.w / 2 + 2,
          t = c.y - CODE_H / 2 - 2,
          b = c.y + CODE_H / 2 + 2;
        let hit = null;
        for (let k = Math.floor(t / BUCKET); k <= Math.floor(b / BUCKET) && !hit; k++) {
          const list = buckets.get(k);
          if (list) for (const z of list) if (l < z.r && r > z.l && t < z.b && b > z.t) hit = z;
        }
        if (!hit) break;
        const pl = r - hit.l,
          pr = hit.r - l,
          pt = b - hit.t,
          pb = hit.b - t;
        const px = Math.min(pl, pr),
          py = Math.min(pt, pb);
        /* a wall that appeared on top of a code (a panel opening) hides it while it walks out */
        const deep = Math.min(px, py) > 14;
        if (deep) c.deep = true;
        const step = deep ? 1.5 : Infinity;
        if (px < py) {
          c.x += (pl < pr ? -1 : 1) * Math.min(px + 0.1, step);
          c.vx *= -0.3;
          c.th = Math.PI - c.th;
        } else {
          c.y += (pt < pb ? -1 : 1) * Math.min(py + 0.1, step);
          c.vy *= -0.3;
          c.th = -c.th;
        }
      }
      /* the section's own edges */
      const top = band.top + CODE_H / 2 + 4,
        bottom = band.bottom - CODE_H / 2 - 4;
      if (c.y < top) ((c.y = top), (c.vy = Math.abs(c.vy) * 0.3), (c.th = -c.th));
      if (c.y > bottom) ((c.y = bottom), (c.vy = -Math.abs(c.vy) * 0.3), (c.th = -c.th));
      if (c.x - c.w / 2 < 6) ((c.x = 6 + c.w / 2), (c.vx = Math.abs(c.vx) * 0.3), (c.th = Math.PI - c.th));
      if (c.x + c.w / 2 > W - 6) ((c.x = W - 6 - c.w / 2), (c.vx = -Math.abs(c.vx) * 0.3), (c.th = Math.PI - c.th));
    };
    const stepCodes = (dt, s, still) => {
      active.length = 0;
      const top = s - MARGIN,
        bottom = s + H + MARGIN;
      for (const c of codes) if (c.y > top && c.y < bottom) active.push(c);
      if (still) return;
      const ppx = mx,
        ppy = my + s,
        R = RING + CLEAR,
        k = 1 - Math.exp(-2.4 * dt);
      for (const c of active) {
        /* the turn rate and the speed drift at random (Ornstein-Uhlenbeck walks: a pull back to
           the mean plus noise that grows with the square root of time), so every path winds
           its own way and no two codes move alike */
        const root = Math.sqrt(dt);
        c.om += -0.9 * c.om * dt + gauss() * 1.25 * root;
        c.th += c.om * dt;
        c.sp = Math.min(SPEED_MAX, Math.max(SPEED_MIN, c.sp + (c.sp0 - c.sp) * 0.5 * dt + gauss() * 3 * root));
        const hx = c.hx - c.x,
          hy = c.hy - c.y,
          hd = Math.hypot(hx, hy);
        if (hd > HOME * 0.4) {
          let d = Math.atan2(hy, hx) - c.th;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          c.th += d * Math.min(1, smooth(HOME * 0.4, HOME * 1.4, hd) * 2.4 * dt);
        }
        /* codes are wide, so they wander a little more sideways than up and down */
        let tx = Math.cos(c.th) * c.sp,
          ty = Math.sin(c.th) * c.sp * 0.75;
        c.vx += (tx - c.vx) * k;
        c.vy += (ty - c.vy) * k;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        /* rule 4: a code inside the pointer's zone walks straight out of it, at up to FLEE
           pixels a second, faster the deeper it is; the zone is measured to the code's edge */
        c.pz = 0;
        c.pd = 1e9;
        if (mx > -1e3) {
          let [dx, dy, d] = gapTo(c, ppx, ppy);
          if (d < R) {
            /* the pointer is on the code itself: leave up or down, the short way out */
            if (d < 0.5) ((dx = 0), (dy = c.y >= ppy ? 1 : -1), (d = 0));
            const f = (R - d) / R,
              len = Math.hypot(dx, dy);
            /* in a crowd, the code nearer the pointer gives way less (see separate) */
            c.pz = f;
            const step = Math.min(R - d, FLEE * dt * (0.4 + 0.6 * f));
            c.x += (dx / len) * step;
            c.y += (dy / len) * step;
            /* and stops wandering back towards it */
            const vin = c.vx * dx + c.vy * dy;
            if (vin < 0) ((c.vx -= (vin * dx) / (len * len)), (c.vy -= (vin * dy) / (len * len)));
            c.pd = Math.min(R, d + step);
          }
        }
      }
      separate();
      separate();
      for (const c of active) walls(c);
      /* the crowd and the walls may not push a code back towards the pointer: what it has
         gained this frame it keeps, unless a wall is in the way */
      if (mx > -1e3)
        for (const c of active) {
          if (c.pd >= R) continue;
          const [dx, dy, d] = gapTo(c, ppx, ppy);
          if (d >= c.pd || d < 0.5) continue;
          const x = c.x,
            y = c.y,
            out = (c.pd - d) / d;
          c.x += dx * out;
          c.y += dy * out;
          walls(c);
          if (blockedBox(c.x - c.w / 2, c.x + c.w / 2, c.y - CODE_H / 2, c.y + CODE_H / 2)) ((c.x = x), (c.y = y));
        }
    };
    /* from the pointer to the nearest point of a code's box */
    const gapTo = (c, px, py) => {
      const dx = Math.max(c.x - c.w / 2, Math.min(px, c.x + c.w / 2)) - px,
        dy = Math.max(c.y - CODE_H / 2, Math.min(py, c.y + CODE_H / 2)) - py;
      return [dx, dy, Math.hypot(dx, dy)];
    };

    /* ---------- rule 5: one code at local progress e ---------- */
    const localE = (c) => {
      if (mode === 'sweep') {
        const u = clamp01((band.bottom - c.y) / (H * 1.3));
        return clamp01((m * 1.35 - u) / 0.35);
      }
      return clamp01((m - c.d) / (1 - STAGGER));
    };
    /* what was drawn, for snapshot(); id is the code a piece came from */
    let curId;
    const record = (kind, text, x, y, w, a, extra) => {
      if (a > 0.05) drawn.push(Object.assign({ kind, text, x, y, w, alpha: a, id: curId }, extra));
    };
    const drawCodes = (dt, s, t, still) => {
      const kIn = still ? 1 : 1 - Math.exp(-dt / 0.25);
      for (const c of active) {
        curId = c.id;
        const sx = c.x,
          sy = c.y - s;
        const covered = c.deep || underPinned(sx - c.w / 2 - 2, sx + c.w / 2 + 2, sy - CODE_H / 2 - 2, sy + CODE_H / 2 + 2);
        /* hidden at once when covered, back over a quarter of a second */
        c.va = covered ? 0 : c.va + (1 - c.va) * kIn;
        if (c.va <= 0.01) continue;
        const isHot = hot !== null && c.cc === hot,
          e = m <= 0 ? 0 : localE(c);
        if (e <= 0) {
          drawText(c.text, sx, sy, c.va, isHot);
          record('code', c.text, sx, sy, c.w, c.va);
          continue;
        }
        const starA = c.va * c.sa;
        if (mode === 'merge') {
          const b = c.mate >= 0 ? codes[c.mate] : null;
          if (b && active.includes(b)) {
            const midX = (c.x + b.x) / 2,
              midY = (c.y + b.y) / 2 - s,
              slide = smooth(0, 0.55, e);
            const own = c.lead ? midX - c.w / 2 - 2 : midX + c.w / 2 + 2;
            const x = sx + (own - sx) * slide,
              y = sy + (midY - sy) * slide,
              ta = c.va * (1 - smooth(0.55, 0.8, e));
            drawText(c.text, x, y, ta, isHot);
            record('code', c.text, x, y, c.w, ta);
            if (c.lead) {
              const a = Math.min(c.va, b.va) * c.sa * smooth(0.82, 1, e);
              drawStar(midX, midY, c.sr + 0.6, a);
              record('star', '', midX, midY, (c.sr + 0.6) * 2, a, { from: 'code' });
            }
          } else {
            const ta = c.va * (1 - smooth(0.3, 0.7, e));
            drawText(c.text, sx, sy, ta, isHot);
            record('code', c.text, sx, sy, c.w, ta);
            drawStar(sx, sy, c.sr, starA * smooth(0.6, 1, e));
            record('star', '', sx, sy, c.sr * 2, starA * smooth(0.6, 1, e), { from: 'code' });
          }
        } else if (mode === 'gather') {
          const ta = c.va * (1 - smooth(0, 0.3, e)),
            spark = smooth(0.05, 0.3, e);
          drawText(c.text, sx, sy, ta, isHot);
          record('code', c.text, sx, sy, c.w, ta);
          const T = c.target >= 0 && landing && !landing.gone ? landing.stars[c.target] : null;
          if (T) {
            const f = ease(clamp01((e - 0.3) / 0.7));
            const ex = T.x + landing.ox + T.dx,
              ey = T.y + landing.oy + T.dy - s;
            const dx = ex - sx,
              dy = ey - sy,
              dist = Math.hypot(dx, dy) || 1;
            const cx = (sx + ex) / 2 - (dy / dist) * c.bend * dist,
              cy = (sy + ey) / 2 + (dx / dist) * c.bend * dist;
            const x = (1 - f) * (1 - f) * sx + 2 * (1 - f) * f * cx + f * f * ex,
              y = (1 - f) * (1 - f) * sy + 2 * (1 - f) * f * cy + f * f * ey;
            const a = c.va * spark * (1 - smooth(0.93, 1, e));
            drawStar(x, y, 1.4 + (T.r - 1.4) * f * 0.6, a);
            record('star', '', x, y, 3, a, { from: 'code' });
          } else {
            const y = sy + smooth(0.3, 1, e) * 6,
              a = starA * spark * (1 - 0.5 * smooth(0.3, 1, e));
            drawStar(sx, y, 1.2 + c.sr * 0.25, a);
            record('star', '', sx, y, 3, a, { from: 'code' });
          }
        } else if (mode === 'sweep') {
          if (e < 0.5) {
            const sc = Math.cos(e * Math.PI);
            drawText(c.text, sx, sy, c.va, isHot, sc);
            record('code', c.text, sx, sy, c.w, c.va * sc);
          } else {
            const p = (e - 0.5) / 0.5,
              r = c.sr * (p < 0.7 ? (p / 0.7) * 1.3 : 1.3 - (0.3 * (p - 0.7)) / 0.3);
            drawStar(sx, sy, r, starA * Math.min(1, p * 2));
            record('star', '', sx, sy, r * 2, starA * Math.min(1, p * 2), { from: 'code' });
          }
        } else if (mode === 'type') {
          const n = c.text.length,
            x0 = sx - c.w / 2;
          if (e < 0.75) {
            const keep = Math.max(1, Math.ceil(n * (1 - e / 0.75)));
            drawText(c.text.slice(0, keep), x0, sy, c.va, isHot, 1, true);
            record('code', c.text.slice(0, keep), x0 + (keep * adv) / 2, sy, keep * adv, c.va);
            if (!still && Math.floor(t * 3 + c.spin) % 2 === 0) {
              ctx.globalAlpha = c.va * 0.55;
              ctx.fillStyle = ink;
              ctx.fillRect(x0 + keep * adv + 1, sy - 5, 1, 10);
            }
          } else {
            const p = (e - 0.75) / 0.25;
            drawText(c.text[0], x0, sy, c.va * (1 - p), isHot, 1, true);
            drawStar(x0 + adv / 2, sy, c.sr * p, starA * p);
            record('star', '', x0 + adv / 2, sy, c.sr * 2 * p, starA * p, { from: 'code' });
          }
        } else {
          /* burst */
          const n = c.text.length,
            x0 = sx - c.w / 2,
            out = smooth(0, 0.45, e),
            back = smooth(0.45, 0.9, e);
          const la = c.va * (1 - smooth(0.6, 0.9, e)) * (1 - 0.3 * out);
          for (let i = 0; i < n; i++) {
            const ang = c.spin + i * 2.399,
              ox = x0 + (i + 0.5) * adv,
              oy = sy;
            const fx = ox + Math.cos(ang) * 16 * out,
              fy = oy + Math.sin(ang) * 16 * out;
            const x = fx + (sx - fx) * back,
              y = fy + (sy - fy) * back;
            drawGlyph(c.text[i], x, y, la, isHot);
            record('glyph', c.text[i], x, y, adv, la);
          }
          const a = starA * smooth(0.75, 1, e);
          drawStar(sx, sy, c.sr * smooth(0.75, 1, e) * 1.1, a);
          record('star', '', sx, sy, c.sr * 2, a, { from: 'code' });
        }
      }
      /* the sweep's line of light */
      if (mode === 'sweep' && m > 0 && m < 1) {
        const u = m * 1.35 - 0.175,
          y = band.bottom - u * H * 1.3 - s;
        if (y > -20 && y < H + 20) {
          const g = ctx.createLinearGradient(0, y - 10, 0, y + 10);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.5, star);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.35 * Math.sin(m * Math.PI);
          ctx.fillStyle = g;
          ctx.fillRect(0, y - 10, W, 20);
        }
      }
    };

    const drawSky = (dt, s, t, still) => {
      curId = undefined;
      const kFade = still ? 1 : 1 - Math.exp(-dt / 0.35),
        kPush = still ? 1 : 1 - Math.exp(-3 * dt);
      const nudge = (p, x, y) => {
        let tx = 0,
          ty = 0;
        if (!still && mx > -1e3) {
          const dx = x - mx,
            dy = y - my,
            d = Math.hypot(dx, dy);
          if (d < 70 && d > 0.01) {
            const f = (1 - d / 70) ** 2 * 12;
            tx = (dx / d) * f;
            ty = (dy / d) * f;
          }
        }
        p.dx += (tx - p.dx) * kPush;
        p.dy += (ty - p.dy) * kPush;
      };
      for (const d of dust) {
        const y = d.y - s;
        if (y < -10 || y > H + 10 || d.gone || underPinned(d.x - 3, d.x + 3, y - 3, y + 3)) continue;
        nudge(d, d.x, y);
        const a = d.a * (still ? 1 : 0.62 + 0.38 * Math.sin(t * d.w + d.ph));
        drawStar(d.x + d.dx, y + d.dy, d.r, a);
        record('star', '', d.x + d.dx, y + d.dy, d.r * 2, a, { from: 'sky' });
      }
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = line;
      for (const c of sky) {
        if (c.t + c.h < s - 80 || c.t > s + H + 80) continue;
        c.fade += ((c.gone ? 0 : 1) - c.fade) * (c.gone ? 1 : kFade);
        if (c.fade <= 0.01) continue;
        const mid = c.t + c.h / 2 - s;
        if (!c.seen && mid < H * 0.9 && mid > H * 0.06) c.seen = true;
        if (c.seen) c.rev = still ? 1 : Math.min(1, c.rev + dt / 1.8);
        /* the first shape below the code section is built by the codes themselves */
        const gathered = c.landing && mode === 'gather';
        const rev = gathered ? smooth(0.6, 1, m) : c.rev;
        if (rev <= 0) continue;
        c.ox = still ? 0 : Math.sin(t * 0.13 + c.ph) * 2.2;
        c.oy = still ? 0 : Math.cos(t * 0.11 + c.ph) * 1.8;
        const n = c.stars.length,
          E = c.edges.length;
        for (const st of c.stars) nudge(st, st.x + c.ox, st.y + c.oy - s);
        c.edges.forEach(([a, b], k) => {
          const p = gathered
            ? smooth(0.82 + (k / E) * 0.12, 0.9 + (k / E) * 0.1, m)
            : smooth(0.35 + (k / E) * 0.45, 0.5 + (k / E) * 0.5, rev);
          if (p <= 0) return;
          const A = c.stars[a],
            B = c.stars[b];
          const ax = A.x + c.ox + A.dx,
            ay = A.y + c.oy + A.dy - s,
            bx = B.x + c.ox + B.dx,
            by = B.y + c.oy + B.dy - s;
          ctx.globalAlpha = c.fade * 0.9;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax + (bx - ax) * p, ay + (by - ay) * p);
          ctx.stroke();
          drawn.push({ kind: 'line', x1: ax, y1: ay, x2: ax + (bx - ax) * p, y2: ay + (by - ay) * p, alpha: c.fade });
        });
        c.stars.forEach((st, i) => {
          const p = gathered ? rev : smooth((i / n) * 0.45, (i / n) * 0.45 + 0.2, rev);
          const a = st.a * p * c.fade * (still ? 1 : 0.72 + 0.28 * Math.sin(t * st.w + st.ph));
          const x = st.x + c.ox + st.dx,
            y = st.y + c.oy + st.dy - s;
          if (underPinned(x - 3, x + 3, y - 3, y + 3)) return;
          drawStar(x, y, st.r, a);
          record('star', '', x, y, st.r * 2, a, { from: 'sky', shape: c.name });
        });
      }
    };

    /* ---------- the loop ---------- */
    let last = performance.now(),
      raf = 0;
    const frame = (now) => {
      raf = 0;
      if (document.hidden || !starImg) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      frames++;
      const still = reduce.matches,
        t = now / 1000,
        s = scrollY;
      pinned = pinnedEls.map((el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left - PAD, r: r.right + PAD, t: r.top - PAD, b: r.bottom + PAD };
      });
      /* rule 5: decide, with a little hysteresis, then play it out over time */
      if (band) {
        const end = band.bottom - s;
        if (end < H * TRIGGER - 24) want = 1;
        else if (end > H * TRIGGER + 24) want = 0;
      }
      m = still ? want : clamp01(m + (Math.sign(want - m) * dt) / TRANS);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.font = FONT;
      ctx.textBaseline = 'middle';
      drawn = [];
      drawSky(dt, s, t, still);
      if (band) {
        stepCodes(dt, s, still);
        drawCodes(dt, s, t, still);
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    let bandKey = '';
    const resize = (full = true) => {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = innerWidth;
      H = innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      readColors();
      prepare();
      collectZones();
      const el = document.querySelector('[data-field-codes]');
      const r = el && el.getBoundingClientRect();
      const key = r ? `${W}:${Math.round(r.top + scrollY)}:${Math.round(r.bottom + scrollY)}` : `${W}`;
      placeSky();
      if (full || key !== bandKey) layoutCodes();
      else assign();
      bandKey = key;
      kick();
    };
    /* page changes (an answer opening, a form updating) move text: measure again on the next
       frame, and once more when transitions have finished */
    let zr = 0,
      zt = 0;
    const remeasure = () => {
      collectZones();
      checkSky();
    };
    const later = () => {
      if (!zr) zr = requestAnimationFrame(() => ((zr = 0), remeasure()));
      clearTimeout(zt);
      zt = setTimeout(remeasure, 400);
    };
    let lw = innerWidth,
      lh = document.documentElement.scrollHeight;
    new ResizeObserver(() => {
      const nh = document.documentElement.scrollHeight;
      if (innerWidth !== lw) {
        lw = innerWidth;
        lh = nh;
        resize(true);
      } else if (Math.abs(nh - lh) > 200) {
        lh = nh;
        resize(false);
      } else later();
    }).observe(document.body);
    /* decoration that never moves text (the cursor, this canvas) is ignored */
    const decor = (n) =>
      n instanceof Element && (n === canvas || n.matches('[data-field-ignore],[data-field-ignore] *,.rf-ring,.rf-dot'));
    document.addEventListener('toggle', later, true);
    document.addEventListener('transitionend', (e) => !decor(e.target) && later(), true);
    addEventListener('resize', () => {
      if (innerWidth !== W || innerHeight !== H) {
        lw = innerWidth;
        resize(innerWidth !== W);
      }
    });
    new MutationObserver((list) => list.some((r) => !decor(r.target)) && later()).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'hidden', 'open', 'style'],
    });
    addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'mouse') ((mx = e.clientX), (my = e.clientY));
      },
      { passive: true },
    );
    document.documentElement.addEventListener('pointerleave', () => (mx = my = -1e4));
    document.addEventListener('visibilitychange', kick);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => resize(false));
    new MutationObserver(() => resize(false)).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    resize(true);
    if (document.fonts) document.fonts.ready.then(() => resize(true));

    return {
      highlight(cc) {
        hot = cc || null;
      },
      refresh: () => resize(true),
      /* switch how codes become stars: merge, gather, sweep, type or burst */
      setTransition(name) {
        if (!MODES.includes(name) || name === mode) return;
        mode = name;
        assign();
      },
      /* what the last frame drew, in screen coordinates, and the field's state; used by the tests */
      snapshot: () => ({
        drawn: drawn.slice(),
        m,
        want,
        mode,
        frames,
        codes: codes.length,
        band: band && { top: band.top, bottom: band.bottom },
        sky: sky.map((c) => ({
          name: c.name,
          l: c.l,
          t: c.t,
          r: c.l + c.w,
          b: c.t + c.h,
          rev: c.rev,
          gone: c.gone,
          landing: !!c.landing,
        })),
        dust: dust.length,
        scroll: scrollY,
      }),
    };
  }

  window.RegionField = { create, modes: MODES.slice() };
})();
