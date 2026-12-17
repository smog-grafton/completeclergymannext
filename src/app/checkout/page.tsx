import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckoutIntentForm } from "@/components/page/CheckoutIntentForm";
import { BookCover } from "@/components/books/BookCover";
import { contentRepository } from "@/lib/data";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};
export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ book?: string }>;
}) {
  const slug = (await searchParams).book;
  const book = slug ? await contentRepository.getBookBySlug(slug) : undefined;
  if (!book) notFound();
  return (
    <section className="page page--muted">
      <div className="content-width checkout-content">
        <Link className="text-link" href={"/books/" + book.slug}>
          ← Back to book
        </Link>
        <h1 className="detail-title">Checkout</h1>
        <div className="checkout-grid">
          <aside>
            <BookCover book={book} size="small" priority />
            <p>{book.authors.map((a) => a.name).join(", ")}</p>
          </aside>
          <div>
            <CheckoutIntentForm
              key={book.slug}
              bookSlug={book.slug}
              bookTitle={book.title}
              price={book.price.amount}
              currency={book.price.currency}
              hasAudio={!!book.hasMedia}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
