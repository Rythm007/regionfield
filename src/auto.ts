/**
 * The <script> build: drop it on a page and every
 * <select data-country> / <select data-region> pair starts working.
 * Region data is fetched per country, next to this file.
 */
import { dataBase, fetchLoader } from './fetch-loader.ts';
import { createEnhancer } from './widget-core.ts';

declare const __VERSION__: string;

const script = document.currentScript as HTMLScriptElement | null;
const enhance = createEnhancer(fetchLoader(dataBase(script?.src, __VERSION__)));

(window as unknown as { regionfield: unknown }).regionfield = { enhance, version: __VERSION__ };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => enhance());
else enhance();
