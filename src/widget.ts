/**
 * The country + region field for bundlers:
 *
 *   import { enhance } from 'regionfield/widget';
 *   enhance(); // wires every <select data-country> on the page
 *
 * Each country's regions are loaded on demand as a separate small chunk.
 */
import { loadCountryFile } from './load.ts';
import { createEnhancer } from './widget-core.ts';

export const enhance: (root?: ParentNode) => void = createEnhancer((country) => loadCountryFile(country));
export { UPDATE_EVENT, type UpdateDetail } from './widget-core.ts';
