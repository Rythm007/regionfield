# Design notebook

Notes from studying well-designed sites and writing by designers, kept for the regionfield website.
Nothing here is applied to the site. Each idea is a candidate; the gallery shows them as examples to
choose from.

How the reading was done: apple.com, claude.com, linear.app, stripe.com, vercel.com, raycast.com and
the designers' own sites are not reachable from this environment, so those were studied through
search results, critiques and published analyses. anthropic.com and one standards document were read
directly. Where a point comes from a third-party analysis rather than the site itself, it says so.

## 1. What the famous sites do

### Apple product pages (from analyses of the pages)

- A page is a row of six to twelve full-screen chapters, each about one feature. One idea per screen.
- The product stays pinned (`position: sticky`) while the copy beside it changes, so the eye has one
  anchor and the words move around it.
- Animations scrub with the scroll bar, forwards and backwards, instead of playing once.
- Headlines are short claims the product can back up, not slogans. Restraint is the point; critics
  warn that cinematic scrolling on a weak message reads as insecurity.
- Takeaway for us: the story section already works as chapters. A fact per chapter, said small and
  plainly, fits better than more motion.

### claude.com and anthropic.com

- anthropic.com (read directly): the hero is one plain sentence, no button above the fold. Facts sit
  inside sentences ("costs 40% less to run"), not in stat boxes. Featured items carry a counter
  ("01 / 04"). Entries are a three-tier card: date, title, one-line deck, then small links. The nav is
  four text links and one filled button, with a skip link first. The footer closes with a short
  mission block, no sales pitch.
- claude.com (third-party extractions, values approximate): a tinted cream canvas instead of white,
  dark warm ink instead of black, a literary serif for headlines with a sans for interface text, one
  coral accent used sparingly, and a muted secondary palette used only for small pictograms, never for
  interface fills.
- Takeaway: our paper background, serif display and single accent are on the same road. The lesson is
  to keep the accent rarer than it is now, and to let numbers live in sentences.

### Linear (critiques and extractions)

- Dark-first. A near-black canvas makes light effects possible: soft pulses of light, star fields,
  hairline borders that glow at their top edge.
- Gradients are faint and used for depth, never as decoration; the more content, the simpler the
  gradient.
- Widely copied, so the look has become generic. Borrow the lighting idea for our dark theme, not the
  style.

### Stripe (critiques and the engineering write-ups)

- A few centrepieces with impressive details, everything else simple (Anthony Hobday's summary).
- The code sample is shown as a real editor or terminal, with a copy button and a live response next
  to it, so a developer sees what they would actually write and get back.
- The famous gradient is a WebGL noise field. Not for us; our canvas already has its own identity.

## 2. What designers write

### Motion (Emil Kowalski's standards, read directly)

- Decide whether to animate by frequency: things used hundreds of times a day get no animation;
  rare moments may delight.
- Entering and leaving: ease-out. Moving on screen: ease-in-out. Never ease-in for interface.
  Built-in curves are weak; use `cubic-bezier(0.23, 1, 0.32, 1)` for ease-out.
- Durations: press feedback 100-160 ms, tooltips 125-200 ms, menus 150-250 ms, interface under
  300 ms. Marketing and explanatory motion may be longer.
- Never scale from 0; start at 0.9-0.97 with opacity 0. Pressed buttons: `scale(0.97)` over 160 ms.
- Transitions can be interrupted mid-way; keyframes restart from zero. Use transitions for anything a
  visitor can reverse.
- Slow where the visitor decides, fast where the system answers.
- Animate transform and opacity; avoid animating layout properties.

### Typography (Butterick, Practical Typography)

- Body text 15-25 px on screen, line spacing 120-145 % of the size, 45-90 characters per line.
- Takeaway: our prose measure is in range; the FAQ answers and docs tables run longer than 90
  characters on wide screens and could be capped.

### Visual rules (Anthony Hobday, "Visual design rules you can safely follow")

- Use a spacing scale (multiples of 8).
- Never put two hard divides (background change, container edge, rule) next to each other.
- Optical alignment beats mathematical alignment.
- No pure black or pure white; tint the greys with the accent hue.
- A button is wider than it is tall, and the treatment is not overused.

### Shadows (Josh Comeau)

- One light source for the whole page, above and slightly left.
- The same ratio of offset to blur for every shadow; elevation changes the size, not the direction.
- Layered, tinted shadows look real; a single grey shadow looks pasted on.

### Interaction details (Rauno Freiberg, summaries only)

- Good interaction feels like an extension of the body: predictable gestures, motion with physics,
  timing that matches intent. Details are a craft that can be reasoned about, not only felt.

## 3. New and uncommon techniques found

- Cartographic framing: contour lines as texture, a graticule (latitude and longitude grid), a
  coordinate strip along the page edge, neatlines around sections. Seen on expedition and map sites,
  almost never on developer sites. It fits a library about places.
- Ink and letterpress: an SVG displacement filter that roughens heading edges very slightly, like a
  proof print.
- Self-drawing lines: SVG stroke-dash animation so a constellation's lines trace themselves in.
- Margin notes pinned to examples with CSS anchor positioning.
- Drop caps (`initial-letter`), balanced headings (`text-wrap: balance`), and `text-wrap: pretty` for
  paragraphs.
- Scroll-tied assembly: an address built line by line as the page scrolls (`animation-timeline:
scroll()`), with a static fallback.
- Shared-element morph: a star in the sky turns into the country field of the form, with the View
  Transitions API.
- Trend reports for 2026 (vendor blogs, opinion): neo-brutalism, kinetic and oversized type, saturated
  "dopamine" palettes, hand-drawn and vintage illustration, tactile 3D, custom cursors. Most of these
  fight a calm editorial site; kinetic type and hand-drawn marks are the only ones worth testing.

## 4. Candidates for the gallery

Internet-informed topics (five examples each):

1. Hero: one plain sentence, big claim, install line, split with monitor, chapter opener.
2. Numbers: in sentences, ledger, counter, map pins, footnote figures.
3. Install and code: terminal, editor with live result, tabs, copy card, diff.
4. Navigation: text links plus one button, centred logo, side index, progress rail, command bar.
5. Buttons and press feedback: five button families with real press timing.
6. Cards and entries: three-tier card, counter rotator, ledger rows, postcards, index cards.
7. Section openers: kicker plus rule, big numeral, chapter title page, margin label, drop cap.
8. Colour: five warm palettes for light and dark, each with one accent.
9. Depth: flat with rules, layered tinted shadows, paper stack, inset wells, lit edges for dark.
10. Footer: mission close, colophon, index, postmark, quiet line.

Self-invented topics (made without looking anything up):

11. Passport: countries as stamps and visas.
12. Typewriter: the address form fills itself, field by field.
13. Region mosaic: each country's regions as a tiled block, coloured by type.

Uncommon techniques (from the research, not seen on library sites):

14. Cartographic framing: graticule, contours, coordinate strip, neatlines.
15. Letterpress ink: roughened heading edges and pressed rules.
16. Sky to form: a star that becomes the form, and an address assembled by scrolling.

Plus the five code-to-star transitions, live from the real field engine: merge, gather, sweep, type,
burst.

## Sources

- https://www.anthropic.com/ (read directly)
- https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md (read directly)
- https://emilkowal.ski/ui/great-animations
- https://practicaltypography.com/summary-of-key-rules.html
- https://anthonyhobday.com/sideprojects/saferules/
- https://www.joshwcomeau.com/css/designing-shadows/
- https://rauno.me/craft/interaction-design
- https://anthonyhobday.com/blog/20230119.html (Linear critique)
- https://anthonyhobday.com/blog/20220810 (Stripe critique)
- https://webtrends.pages.dev/posts/apple-product-page-design-analysis
- https://ddingpy.github.io/mynote/posts/building-an-apple-style-scroll-experience-like-the-macbook-neo-page
- https://www.webdesignhot.com/design.md/claude-ai/
- https://ggprompts.github.io/htmlstyleguides/styles/topographic-map.html
- https://axismaps.com/blog/contour-maps-in-a-web-browser
- https://www.figma.com/resource-library/web-design-trends/
- https://www.designrush.com/trends/web-design-trends
