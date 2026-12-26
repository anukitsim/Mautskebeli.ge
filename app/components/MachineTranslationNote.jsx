'use client';

// Shown at the top of English content pages: says the text is a machine
// translation and offers the Georgian original. When the translation is
// not finished yet (complete = false), it says so instead of hiding it.
//
// Not finished = the server stopped after a few seconds so the page would
// not hang; the rest is translated on the next request. So the page reloads
// itself a few seconds later to show more — again and again while each
// reload makes progress (fewer Georgian letters), at most 6 times, and only
// while the reader is still near the top, so it never jumps mid-read. No
// progress (e.g. the monthly free amount is used up) stops it at once.

import { useEffect } from 'react';
import { useLanguage } from '@/app/context/LanguageContext';

const MAX_RELOADS = 6;
const RELOAD_AFTER_MS = 4000;

export default function MachineTranslationNote({ complete = true, className = '' }) {
  const { language, t, changeLanguage } = useLanguage();

  useEffect(() => {
    if (language !== 'en' || complete) return undefined;
    const key = `mt-reload:${window.location.pathname}`;
    const georgianLeft = (document.body.innerText.match(/[\u10D0-\u10FF]/g) || []).length;
    let state = { tries: 0, left: null };
    try { state = JSON.parse(sessionStorage.getItem(key)) || state; } catch {}
    const noProgress = state.left !== null && georgianLeft >= state.left;
    if (state.tries >= MAX_RELOADS || noProgress) return undefined;
    const timer = setTimeout(() => {
      if (window.scrollY > 600) return; // reader is reading: don't move the page
      try { sessionStorage.setItem(key, JSON.stringify({ tries: state.tries + 1, left: georgianLeft })); } catch {}
      window.location.reload();
    }, RELOAD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [language, complete]);

  if (language !== 'en') return null;

  return (
    <p
      lang="en"
      className={`my-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#AD88C6]/40 bg-[#AD88C6]/10 px-3 py-2 text-sm text-[#474F7A] ${className}`}
    >
      <span>{complete ? t('mt.note') : t('mt.pending')}</span>
      <button
        type="button"
        onClick={() => changeLanguage('ka')}
        className="font-semibold underline underline-offset-2 hover:text-[#AD88C6]"
      >
        {t('mt.original')}
      </button>
    </p>
  );
}
