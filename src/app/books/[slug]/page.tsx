import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookCard, StickyBookOverview } from "@/components/books";
import { JsonLd } from "@/components/page/JsonLd";
import { RichText } from "@/components/page/RichText";
import { contentRepository } from "@/lib/data";
import { contentMetadata } from "@/lib/siteMetadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  return contentMetadata("books", (await params).slug, "Book");
}

export default async function BookDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const book = await contentRepository.getBookBySlug((await params).slug);
  if (!book) notFound();
  const related = await contentRepository.getRelatedBooks(book.id, 4);
  return (
    <article className="page">
      <div className="content-width">
        <StickyBookOverview book={book}>
          <RichText
            blocks={book.description}
            html={book.descriptionHtml}
            className=""
          />
          {book.chapters.length > 0 && (
            <section style={{ marginTop: 44 }}>
              <p className="eyebrow">
                {book.accessType === "free"
                  ? "Inside this book"
                  : "Sample chapters"}
              </p>
              {book.chapters.map((ch) => (
                <div
                  className="resource-row"
                  key={ch.id}
                  style={{ gridTemplateColumns: "46px 1fr" }}
                >
                  <p className="resource-row__type">
                    {String(ch.number).padStart(2, "0")}
                  </p>
                  <div>
                    <h3>{ch.title}</h3>
                    <p>{ch.summary}</p>
                    {ch.bodyHtml && (
                      <Link
                        className="text-link"
                        href={
                          "/books/" +
                          book.slug +
                          "/read?format=chapters&chapter=" +
                          ch.number +
                          (book.accessType === "free" ? "" : "&sample=1")
                        }
                      >
                        Read chapter →
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )}
        </StickyBookOverview>
        {related.length ? (
          <section style={{ marginTop: 90 }}>
            <div className="section-heading">
              <h2>Related books</h2>
              <Link href="/books">Browse the library →</Link>
            </div>
            <div className="grid-4">
              {related.map((item) => (
                <BookCard key={item.id} book={item} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Book",
          name: book.title,
          description: book.shortDescription,
          author: book.authors.map((author) => ({
            "@type": "Person",
            name: author.name,
          })),
          isbn: book.isbn,
          numberOfPages: book.pageCount || undefined,
          offers:
            ["purchase", "purchase_or_subscription"].includes(
              book.accessType,
            ) &&
            book.price.amount > 0 &&
            (book.reader?.available || book.hasMedia)
              ? {
                  "@type": "Offer",
                  price: book.price.amount,
                  priceCurrency: book.price.currency,
                  availability: "https://schema.org/InStock",
                }
              : undefined,
        }}
      />
    </article>
  );
}
