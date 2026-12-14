/**
 * Test harness: a static file server over the repository and a Chromium
 * page that loads the widget either as the <script> build (dist/auto.js)
 * or as an ES module (dist/widget.js), so every behaviour is checked
 * through both loaders.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export type Mode = 'auto' | 'module';
export const MODES: Mode[] = ['auto', 'module'];

export interface Harness {
  browser: Browser;
  origin: string;
  close(): Promise<void>;
}

export async function startHarness(): Promise<Harness> {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
    const file = resolve(ROOT, `.${path}`);
    if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end('not found');
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no server address');
  const browser = await chromium.launch();
  return {
    browser,
    origin: `http://127.0.0.1:${address.port}`,
    async close() {
      await browser.close();
      await new Promise((done) => server.close(done));
    },
  };
}

export interface OpenOptions {
  lang?: string;
  /** Path the <script> build is loaded from (auto mode only). */
  scriptPath?: string;
  /** Extra code run before the widget, e.g. to slow down requests. */
  setup?: (page: Page) => Promise<unknown>;
  /** Browser language list, for data-selected="auto". */
  locale?: string;
}

export interface OpenPage {
  page: Page;
  errors: string[];
  warnings: string[];
}

export async function openPage(harness: Harness, mode: Mode, body: string, options: OpenOptions = {}): Promise<OpenPage> {
  const context = await harness.browser.newContext(options.locale ? { locale: options.locale } : {});
  const page = await context.newPage();
  const errors: string[] = [];
  const warnings: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await options.setup?.(page);
  const loader =
    mode === 'auto'
      ? `<script src="${options.scriptPath ?? '/dist/auto.js'}"></script>`
      : `<script type="module">import { enhance } from '/dist/widget.js'; window.regionfield = { enhance }; enhance();</script>`;
  const html = `<!doctype html><html lang="${options.lang ?? 'en'}"><head><meta charset="utf-8">${loader}</head><body>${body}</body></html>`;
  await page.route(`${harness.origin}/__test__.html`, (route) =>
    route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }),
  );
  await page.goto(`${harness.origin}/__test__.html`);
  await page.waitForFunction(() => 'regionfield' in window);
  return { page, errors, warnings };
}

/** Resolves when the region select next reports an update, returning its detail. */
export function nextUpdate(page: Page, regionSelector = '[data-region]') {
  return page.evaluate(
    (selector) =>
      new Promise<{ country: string; show: boolean; count: number }>((done, fail) => {
        setTimeout(() => fail(new Error(`no regionfield:update on ${selector} within 5 s`)), 5000);
        document.querySelector(selector)?.addEventListener(
          'regionfield:update',
          (event) => {
            const detail = (event as CustomEvent).detail;
            done({ country: detail.country, show: detail.field?.show ?? false, count: detail.regions.length });
          },
          { once: true },
        );
      }),
    regionSelector,
  );
}

/** Picks a country like a user would and waits for the region field to follow. */
export async function chooseCountry(
  page: Page,
  code: string,
  countrySelector = '[data-country]',
  regionSelector = '[data-region]',
) {
  const update = nextUpdate(page, regionSelector);
  await page.selectOption(countrySelector, code);
  return update;
}

export interface SelectState {
  value: string;
  hidden: boolean;
  disabled: boolean;
  required: boolean;
  options: { value: string; text: string }[];
}

export function selectState(page: Page, selector: string): Promise<SelectState> {
  return page.$eval(selector, (element) => {
    const select = element as HTMLSelectElement;
    let hidden = false;
    for (let node: Element | null = select; node; node = node.parentElement) if ((node as HTMLElement).hidden) hidden = true;
    return {
      value: select.value,
      hidden,
      disabled: select.disabled,
      required: select.required,
      options: [...select.options].map((option) => ({ value: option.value, text: option.text })),
    };
  });
}
