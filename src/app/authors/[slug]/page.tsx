import { notFound } from "next/navigation";
import Link from "next/link";
import { contentRepository } from "@/lib/data";
import { BookCard } from "@/components/books/BookCard";
import { ResourceCard } from "@/components/editorial";
import { toArticleResource } from "@/components/page/adapters";
import Image from "@/components/media/EditorialImage";
export default async function AuthorPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const author = (await contentRepository.getAuthors()).find(
    (a) => a.slug === slug,
  );
  if (!author) notFound();
  const [books, articles] = await Promise.all([
    contentRepository.getBooks({ author: slug, perPage: 4 }),
    contentRepository.getArticles({ author: slug, perPage: 9 }),
  ]);
  return (
    <article className="page">
      <div className="content-width">
        <header className="contributor">
          {author.portrait && (
            <Image
              src={author.portrait.url}
              width={128}
              height={128}
              alt={author.name}
            />
          )}
          <div>
            <p className="eyebrow">{author.role}</p>
            <h1 className="detail-title">{author.name}</h1>
            {author.shortBio && <p>{author.shortBio}</p>}
          </div>
        </header>
        {books.data.length > 0 && (
          <section>
            <div className="section-heading">
              <h2>Books</h2>
              <Link href={"/books?author=" + encodeURIComponent(slug)}>
                View all books →
              </Link>
            </div>
            <div className="grid-4">
              {books.data.map((b) => (
                <BookCard key={b.id} book={b} />
              ))}
            </div>
          </section>
        )}
        {articles.data.length > 0 && (
          <section>
            <div className="section-heading">
              <h2>Articles</h2>
              <Link href={"/articles?author=" + encodeURIComponent(slug)}>
                View all articles →
              </Link>
            </div>
            <div className="resource-grid">
              {articles.data.map((a) => (
                <ResourceCard key={a.id} resource={toArticleResource(a)} />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
