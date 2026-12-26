// utils/translate/server.js — for server components that fetch WordPress:
//   const data = await englishIfNeeded(await res.json());
// On English pages the texts come back translated; on Georgian pages the
// data is returned unchanged (no work, no cost).

import { getLang } from '../i18n/server';
import { translateWpJson } from './wp';

// The result carries a hidden flag: isTranslationIncomplete(post) tells the
// page to show "being prepared" and finish on reload.
export async function englishIfNeeded(data, options) {
  if (getLang() !== 'en') return data;
  const { data: out, complete } = await translateWpJson(data, options);
  if (out && typeof out === 'object' && !complete) {
    Object.defineProperty(out, '__mtIncomplete', { value: true, enumerable: false });
  }
  return out;
}

export function isTranslationIncomplete(data) {
  return Boolean(data && data.__mtIncomplete);
}
