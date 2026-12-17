"use client";

import { PdfReader } from "./PdfReader";

/**
 * Compatibility entry point for existing imports. All flipbook reading now
 * uses the protected PDF.js reader and OpenPageFlip presentation layer, rather
 * than a separate public-image pager.
 */
export function FlipbookReader({ slug, title }: { slug: string; title: string }) {
  return <PdfReader endpoint={`/books/${encodeURIComponent(slug)}/reader`} title={title} initialMode="flipbook" />;
}
