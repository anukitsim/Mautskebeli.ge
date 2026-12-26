import { getLang } from "@/utils/i18n/server";
import { englishIfNeeded, isTranslationIncomplete } from '@/utils/translate/server';
import MachineTranslationNote from '@/app/components/MachineTranslationNote';
import { translateUi } from "@/utils/i18n/dictionary";
import { localizePath } from "@/utils/i18n/paths";
import Image from 'next/image';
import { notFound } from 'next/navigation';
import moment from 'moment';
import 'moment/locale/ka';
import { decode } from 'html-entities';
import sanitizeHtml from 'sanitize-html';
import { load } from 'cheerio';
import React from 'react';

import ShareButtons from './ShareButtons';
import ReadingTracker from '../../components/ReadingTracker';
import { createReadingTicket } from '@/utils/stats/ticket';

// Fetch the book details
async function fetchBook(id) {
  const apiUrl = `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/wp/v2/mau-books/${id}?acf_format=standard&_fields=id,title,acf,date`;

  try {
    const res = await fetch(apiUrl, {
      next: { revalidate: 10 },
    });

    if (!res.ok) {
      console.error(`Failed to fetch book with id ${id}: ${res.status} ${res.statusText}`);
      return null;
    }

    const book = await res.json();
    return book;
  } catch (error) {
    console.error(`Error fetching book with id ${id}:`, error);
    return null;
  }
}

// Generate Metadata for the Book
export async function generateMetadata({ params }) {
  const { id } = params;
  const book = await englishIfNeeded(await fetchBook(id));

  if (!book) {
    return {
      title: 'Book Not Found',
      description: 'This book does not exist.',
    };
  }

  // Admins edit the "title" field in the meta box as the real editorial
  // title; the native WP title (top of the editor) is a separate field
  // that's easy to forget to keep in sync. Prefer the ACF field so the
  // site shows whatever the admin actually intended.
  const decodedTitle = decode(book.acf.title || book.title.rendered || '');
  const description = book.acf.text || book.acf.sub_title || '';
  const decodedDescription = decode(description);

  let imageUrl = 'https://www.mautskebeli.ge/images/default-og-image.jpg';
  if (book.acf.image) {
    if (typeof book.acf.image === 'string' && book.acf.image.startsWith('http')) {
      imageUrl = book.acf.image;
    } else if (typeof book.acf.image === 'string') {
      imageUrl = `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}${book.acf.image}`;
    } else if (typeof book.acf.image === 'object' && book.acf.image?.url) {
      imageUrl = book.acf.image.url.startsWith('http') ? book.acf.image.url : `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}${book.acf.image.url}`;
    }
  }
  imageUrl = imageUrl.split('?')[0];

  const metadataBase = new URL('https://www.mautskebeli.ge');

  return {
    metadataBase,
    alternates: { canonical: `/books/${book.id || id}` },
    title: decodedTitle,
    description: decodedDescription,
    openGraph: {
      title: decodedTitle,
      description: decodedDescription,
      url: `/books/${id}`,
      type: 'book',
      images: [imageUrl],
      locale: 'ka_GE',
      siteName: 'Mautskebeli',
    },
    twitter: {
      card: 'summary_large_image',
      title: decodedTitle,
      description: decodedDescription,
      images: [imageUrl],
    },
  };
}

function formatDate(dateString) {
  if (getLang() === 'en') return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${dateString}Z`));
  moment.locale('ka');
  return moment(dateString).format('LL');
}

function decodeHTMLEntities(str) {
  return decode(str);
}

function getSanitizedContent(content) {
  const sanitized = sanitizeHtml(content, {
    allowedTags: [
      'b', 'i', 'em', 'strong', 'a', 'p', 'blockquote',
      'ul', 'ol', 'li', 'br', 'span', 'h1', 'h2', 'h3',
      'h4', 'h5', 'h6', 'img', 'video', 'source', 'audio',
      'figure', 'figcaption', 'div',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'class', 'style'],
      video: ['src', 'controls', 'width', 'height', 'poster', 'style'],
      audio: ['src', 'controls'],
      source: ['src', 'type'],
      span: ['style'],
      p: ['style', 'class'],
      blockquote: ['cite', 'style'],
      figure: ['class', 'style'],
      figcaption: ['class'],
      div: ['class', 'style'],
    },
    allowedSchemes: ['http', 'https', 'data'],
  });

  const $ = load(sanitized);

  $('blockquote').each((_, elem) => {
    $(elem).css('margin-left', '20px');
    $(elem).css('padding-left', '15px');
    $(elem).css('border-left', '5px solid #ccc');
    $(elem).css('font-style', 'italic');
  });

  $('a').each((_, elem) => {
    $(elem).attr('target', '_blank');
    $(elem).attr('rel', 'noopener noreferrer');
  });

  $('img').each((_, elem) => {
    let src = $(elem).attr('src');
    if (src && !src.startsWith('http')) {
      src = `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL || 'https://mautskebeli.wpenginepowered.com'}${src}`;
    }
    src = src?.replace(/-\d+x\d+(?=\.\w{3,4}$)/, '');
    $(elem).attr('src', src);
    $(elem).removeAttr('width');
    $(elem).removeAttr('height');
  });

  return $.html();
}

const BookPage = async ({ params }) => {
  const lang = getLang();
  const t = (ka) => translateUi(lang, ka);
  const localize = (path) => localizePath(path, lang);
  const { id } = params;
  const book = await englishIfNeeded(await fetchBook(id));

  if (!book) {
    notFound();
  }

  // Reading statistics: null (no tracker) unless statistics are switched on.
  const readingTicket = createReadingTicket({ type: 'book', postId: book.id, lang: 'ka' });

  book.formattedDate = formatDate(book.date);
  book.title.rendered = decodeHTMLEntities(book.acf.title || book.title.rendered);

  const wpBase = process.env.NEXT_PUBLIC_WORDPRESS_API_URL || 'https://mautskebeli.wpenginepowered.com';
  let bookImageSrc = '/images/default-og-image.jpg';
  if (book.acf?.image) {
    const img = book.acf.image;
    if (typeof img === 'string') {
      bookImageSrc = img.startsWith('http') ? img : `${wpBase}${img}`;
    } else if (typeof img === 'object' && img?.url) {
      bookImageSrc = img.url.startsWith('http') ? img.url : `${wpBase}${img.url}`;
    }
  }

  let sanitizedContent = getSanitizedContent(book.acf.text);

  return (
    <section className="w-full mx-auto mt-10 px-4 lg:px-0 overflow-x-hidden relative">
      <div className="w-full lg:w-[60%] mx-auto bg-opacity-90 p-5 rounded-lg">
        <div className="w-full h-auto mb-5">
          <Image
            src={bookImageSrc}
            alt={book.title.rendered}
            width={800}
            height={450}
            style={{ objectFit: 'cover' }}
            className="rounded-lg w-full"
          />
        </div>

        <h1 className="text-[32px] sm:text-[64px] font-light leading-none text-[#474F7A] mt-[24px] mb-5">
          {book.title.rendered}
        </h1>
        <h3 className="sm:text-[34px] lg:text-[34px] font-light text-[#474F7A] mt-[24px] mb-5">
          {book.acf.sub_title}
        </h3>
        <h2 className="text-[16px] sm:text-[24px] font-extrabold text-[#AD88C6] mb-5">
          {book.acf.author}
        </h2>
        <h3 className="text-[14px] sm:text-[20px] text-[#8D91AB] mb-5">
          {book.acf['რეცენზიის_ავტორი']}
        </h3>
        <p className="text-[#474F7A] font-semibold pb-10">
          {book.formattedDate}
        </p>

        <MachineTranslationNote complete={!isTranslationIncomplete(book)} />
        <div
          data-reading-body
          className="text-[#474F7A] text-[14px] sm:text-[16px] font-normal lg:text-justify leading-[30px] sm:leading-[35px] mt-5"
          dangerouslySetInnerHTML={{ __html: sanitizedContent }}
        ></div>

        {/* Share Buttons */}
        <div className="mt-10">
          <ShareButtons bookId={id} title={book.title.rendered} />
        </div>
        <ReadingTracker ticket={readingTicket} contentSelector="[data-reading-body]" />
      </div>
    </section>
  );
};

export default BookPage;
