// utils/translate/bots.js — is this request from a search engine or other bot?
//
// Bots (Google, Bing, AI crawlers, link-preview fetchers…) read the English
// pages too, and there are many of them. They get translations that already
// exist, but never start new ones: new translations are spent on readers.
// A page is translated the first time a person opens it; bots then see it.

import { headers } from 'next/headers';

const BOT = /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebot|embedly|quora link preview|whatsapp|telegrambot|discordbot|slackbot|linkedinbot|pinterest|archiver|lighthouse|pagespeed|headlesschrome|python-requests|aiohttp|curl\/|wget|go-http-client|okhttp|httpclient|scrapy|semrush|ahrefs|mj12|dotbot|dataforseo|bytespider|gptbot|chatgpt-user|oai-searchbot|claudebot|claude-web|anthropic-ai|perplexity|ccbot|google-extended|petalbot|yandex|baiduspider|duckduckbot|applebot|amazonbot|meta-externalagent/i;

export function isBotUserAgent(ua) {
  return !ua || BOT.test(ua);
}

// Inside a request (page, metadata, route handler): true for bots.
// Outside a request (tests, build): false.
export function isBotRequest() {
  try {
    return isBotUserAgent(headers().get('user-agent') || '');
  } catch {
    return false;
  }
}
