// utils/translate/provider.js — the machine-translation service (server only).
//
// MT_PROVIDER=microsoft  Microsoft Translator (free plan: 2M characters/month)
//   MT_MICROSOFT_KEY     the resource key from the Azure portal
//   MT_MICROSOFT_REGION  the resource region, e.g. "westeurope"
// MT_PROVIDER=deepl      DeepL API Free (500k characters/month, stops at the limit)
//   MT_DEEPL_KEY         the "Authentication Key for DeepL API" (ends in :fx on Free)
// MT_PROVIDER=google     Google Cloud Translation (500k characters/month free;
//   MT_GOOGLE_KEY        Google BILLS beyond that: the site's own monthly cap
//                        in index.js keeps it at 450k)
// MT_PROVIDER=mock       no network: Georgian letters → Latin letters, for
//                        testing layouts locally. Never use in production.
// (not set)              translation is off; English pages show the Georgian.

const MICROSOFT_URL = 'https://api.cognitive.microsofttranslator.com/translate';

// Microsoft limits: ≤ 1000 texts and ≤ 50,000 characters per request.
export const MAX_BATCH_ITEMS = 50; // DeepL: at most 50 texts per request
export const MAX_BATCH_CHARS = 10_000; // smaller batches = each finishes fast

export function providerName() {
  const name = process.env.MT_PROVIDER || '';
  if (name === 'microsoft' && process.env.MT_MICROSOFT_KEY) return 'microsoft';
  if (name === 'deepl' && process.env.MT_DEEPL_KEY) return 'deepl';
  if (name === 'google' && process.env.MT_GOOGLE_KEY) return 'google';
  if (name === 'mock') return 'mock';
  return '';
}

async function microsoft(texts, { html }) {
  const params = new URLSearchParams({ 'api-version': '3.0', from: 'ka', to: 'en' });
  if (html) params.set('textType', 'html');
  const headers = {
    'Content-Type': 'application/json; charset=UTF-8',
    'Ocp-Apim-Subscription-Key': process.env.MT_MICROSOFT_KEY,
  };
  if (process.env.MT_MICROSOFT_REGION) {
    headers['Ocp-Apim-Subscription-Region'] = process.env.MT_MICROSOFT_REGION;
  }
  const res = await fetch(`${MICROSOFT_URL}?${params}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(texts.map((Text) => ({ Text }))),
    cache: 'no-store',
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error(`Microsoft Translator ${res.status}: ${detail}`);
  }
  const data = await res.json();
  return data.map((item) => item?.translations?.[0]?.text ?? '');
}

async function deepl(texts, { html }) {
  const key = process.env.MT_DEEPL_KEY;
  // Free-plan keys end in ":fx" and use the api-free address.
  const url = key.endsWith(':fx') ? 'https://api-free.deepl.com/v2/translate' : 'https://api.deepl.com/v2/translate';
  const body = { text: texts, source_lang: 'KA', target_lang: 'EN-US' };
  if (html) body.tag_handling = 'html';
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `DeepL-Auth-Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`DeepL ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return (data.translations || []).map((t) => t?.text ?? '');
}

async function google(texts, { html }) {
  const url = `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(process.env.MT_GOOGLE_KEY)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: texts, source: 'ka', target: 'en', format: html ? 'html' : 'text' }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Google Translate ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return (data?.data?.translations || []).map((t) => t?.translatedText ?? '');
}

// Test-only: Georgian letters → Latin, so English pages look "translated".
const LATIN = {
  'ა': 'a', 'ბ': 'b', 'გ': 'g', 'დ': 'd', 'ე': 'e', 'ვ': 'v', 'ზ': 'z', 'თ': 't',
  'ი': 'i', 'კ': 'k', 'ლ': 'l', 'მ': 'm', 'ნ': 'n', 'ო': 'o', 'პ': 'p', 'ჟ': 'zh',
  'რ': 'r', 'ს': 's', 'ტ': 't', 'უ': 'u', 'ფ': 'p', 'ქ': 'k', 'ღ': 'gh', 'ყ': 'q',
  'შ': 'sh', 'ჩ': 'ch', 'ც': 'ts', 'ძ': 'dz', 'წ': 'ts', 'ჭ': 'ch', 'ხ': 'kh',
  'ჯ': 'j', 'ჰ': 'h',
};
async function mock(texts) {
  // MT_MOCK_DELAY_MS: pretend to be slow (tests of unfinished translations).
  const delay = Number(process.env.MT_MOCK_DELAY_MS || 0);
  if (delay) await new Promise((r) => setTimeout(r, delay));
  return texts.map((t) => t.replace(/[ა-ჿ]/g, (c) => LATIN[c] || c));
}

export async function translateBatch(texts, { html = false } = {}) {
  const name = providerName();
  if (name === 'microsoft') return microsoft(texts, { html });
  if (name === 'deepl') return deepl(texts, { html });
  if (name === 'google') return google(texts, { html });
  if (name === 'mock') return mock(texts);
  throw new Error('Machine translation is not configured (MT_PROVIDER).');
}
