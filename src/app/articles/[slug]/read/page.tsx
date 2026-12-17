import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PdfReader } from "@/components/books";
import { contentRepository } from "@/lib/data";

export const metadata: Metadata = { title: "PDF article reader" };

export default async function ArticlePdfReaderPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; format?: string }>;
}) {
  const article = await contentRepository.getArticleBySlug((await params).slug);
  if (!article || !article.hasPdf) notFound();
  const query = await searchParams;
  const page = Number(query.page ?? 1);

  return (
    <PdfReader
      endpoint={`/articles/${encodeURIComponent(article.slug)}/reader`}
      title={article.title}
      initialPage={Number.isFinite(page) ? page : 1}
      initialMode={
        query.format === "flipbook" && article.pdfFlipbookEnabled
          ? "flipbook"
          : "standard"
      }
    />
  );
}
