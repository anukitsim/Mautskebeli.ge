// middleware.js — English version of the site.
//
// Mautskebeli is a Georgian site: Georgian is ALWAYS the default.
//
//   /en/news/x  → serves the normal /news/x page with the request header
//                 x-site-lang: en, so it renders in English.
//   /news/x     → Georgian. Only exception: the reader clicked a link while
//                 reading an English page (the request comes FROM an /en
//                 page of this site); then they get /en/news/x, so English
//                 readers stay in English while they click around.
//
// Nothing is remembered between visits: opening mautskebeli.ge, a Georgian
// link or a Google result always gives Georgian. (An earlier version kept a
// one-year "English" cookie; it is deleted here when a browser still has it.)
//
// The GEO button / "Read the original" / ?lang=ka set a short "just chose
// Georgian" cookie, so the first Georgian page after leaving English isn't
// sent back to English because it was opened from an English page.
//
// The x-site-lang header is always set here (never trusted from the browser).

import { NextResponse } from 'next/server';
import { LANG_COOKIE, LANG_HEADER } from './utils/i18n/config';
import { hasEnPrefix, localizePath, stripLangPrefix } from './utils/i18n/paths';

const JUST_CHOSE_GEORGIAN_SECONDS = 30;

function withLang(request, lang) {
  const headers = new Headers(request.headers);
  headers.set(LANG_HEADER, lang);
  return headers;
}

// Was this request made from an English page of this site?
function comesFromEnglishPage(request) {
  const referer = request.headers.get('referer');
  if (!referer) return false;
  try {
    const from = new URL(referer);
    return from.host === request.nextUrl.host && hasEnPrefix(from.pathname);
  } catch {
    return false;
  }
}

// Remove the old one-year "English" cookie if this browser still has it.
function forgetOldEnglishChoice(request, response) {
  if (request.cookies.get(LANG_COOKIE)?.value === 'en') {
    response.cookies.delete(LANG_COOKIE);
  }
  return response;
}

export function middleware(request) {
  const { pathname } = request.nextUrl;

  // ?lang=ka / ?lang=en on a link: open that language at the clean address.
  const forced = request.nextUrl.searchParams.get('lang');
  if (forced === 'ka' || forced === 'en') {
    const url = request.nextUrl.clone();
    url.searchParams.delete('lang');
    url.pathname = localizePath(pathname, forced);
    const response = NextResponse.redirect(url, 307);
    if (forced === 'ka') {
      response.cookies.set(LANG_COOKIE, 'ka', { path: '/', sameSite: 'lax', maxAge: JUST_CHOSE_GEORGIAN_SECONDS });
    } else {
      response.cookies.delete(LANG_COOKIE);
    }
    return response;
  }

  if (hasEnPrefix(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = stripLangPrefix(pathname);
    const response = NextResponse.rewrite(url, {
      request: { headers: withLang(request, 'en') },
    });
    return forgetOldEnglishChoice(request, response);
  }

  const justChoseGeorgian = request.cookies.get(LANG_COOKIE)?.value === 'ka';
  if (!justChoseGeorgian && comesFromEnglishPage(request)) {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(pathname, 'en');
    return forgetOldEnglishChoice(request, NextResponse.redirect(url, 307));
  }

  const response = NextResponse.next({ request: { headers: withLang(request, 'ka') } });
  return forgetOldEnglishChoice(request, response);
}

export const config = {
  // Pages only: not Next internals, API routes, the owners' dashboard,
  // or files such as /images/logo.png, /robots.txt, /sitemap.xml.
  matcher: ['/((?!_next/|api/|admin|.*\\.[A-Za-z0-9]+$).*)'],
};
