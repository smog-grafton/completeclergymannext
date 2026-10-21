import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookReader, PdfReader } from "@/components/books";
import { contentRepository } from "@/lib/data";

export const metadata: Metadata = { title: "Online reader" };

export default async function BookReaderPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ chapter?: string; page?: string; format?: string; sample?: string }> }) {
  const book = await contentRepository.getBookBySlug((await params).slug);
  if (!book) notFound();
  const query = await searchParams;
  const chapter = Number(query.chapter ?? 1);
  const preview = query.sample === "1";
  const page = Number(query.page ?? 1);
  const hasPdfReader = Boolean(book.reader?.available) && !preview;
  return <section className="page page--muted"><div className={hasPdfReader ? "" : "content-width"}>{hasPdfReader ? <PdfReader endpoint={`/books/${encodeURIComponent(book.slug)}/reader`} title={book.title} initialPage={Number.isFinite(page) ? page : 1} initialMode={query.format === "flipbook" && book.reader?.flipbookEnabled ? "flipbook" : "standard"} chapters={book.chapters.map((item) => ({ id: item.id, number: item.number, title: item.title, startPage: item.startPage, endPage: item.endPage }))} purchaseHref={`/checkout?book=${book.slug}`} /> : <BookReader book={book} initialChapter={Number.isFinite(chapter) ? chapter : 1} preview={preview} />}</div></section>;
}
