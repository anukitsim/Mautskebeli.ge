// /api/en/youtube/<route> — YouTube Data API answers, with Georgian titles
// and descriptions translated (podcast page, video lists).
//
// Browser components on English pages call this instead of YouTube
// (LanguageContext redirects their GET requests here, key included as the
// page already sends it). Lists: titles only (cheap). One video: title and
// description. Translations are stored and reused like everything else.

import { NextResponse } from 'next/server';
import { isMachineTranslationOn, translateContent } from '@/utils/translate';

const ALLOWED = /^(playlistItems|videos|playlists|search|channels)$/;
const GEORGIAN = /[\u10D0-\u10FF]/;

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const route = (params.path || []).join('/');
  if (!ALLOWED.test(route)) {
    return NextResponse.json({ error: 'not allowed' }, { status: 404 });
  }
  const upstream = `https://www.googleapis.com/youtube/v3/${route}${request.nextUrl.search}`;

  let res;
  try {
    res = await fetch(upstream, { next: { revalidate: 300 } });
  } catch {
    return NextResponse.json({ error: 'YouTube unreachable' }, { status: 502 });
  }
  if (!res.ok) {
    return new NextResponse(await res.text(), { status: res.status, headers: { 'content-type': 'application/json' } });
  }

  const data = await res.json();
  const items = Array.isArray(data.items) ? data.items : [];
  const single = items.length === 1;
  const text = {};
  items.forEach((item, i) => {
    const s = item.snippet || {};
    if (GEORGIAN.test(s.title || '')) text[`t${i}`] = s.title;
    if (single && GEORGIAN.test(s.description || '')) text[`d${i}`] = s.description;
  });

  let complete = true;
  if (Object.keys(text).length && isMachineTranslationOn()) {
    const out = await translateContent({ text }, { deadlineMs: 8000 });
    complete = out.complete;
    items.forEach((item, i) => {
      if (!item.snippet) return;
      if (out.text[`t${i}`]) item.snippet = { ...item.snippet, title: out.text[`t${i}`] };
      if (out.text[`d${i}`]) item.snippet = { ...item.snippet, description: out.text[`d${i}`] };
    });
  }

  return NextResponse.json(data, {
    headers: {
      'x-translation-complete': String(complete),
      'Cache-Control': complete || !isMachineTranslationOn()
        ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600'
        : 'no-store',
    },
  });
}
