import type { Metadata } from "next";
import Image from "@/components/media/EditorialImage";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthorMeta, ResourceCard } from "@/components/editorial";
import { MediaPlaybackGate } from "@/components/media";
import { JsonLd } from "@/components/page/JsonLd";
import { RichText } from "@/components/page/RichText";
import {
  toArticleResource,
  toEditorialAuthor,
} from "@/components/page/adapters";
import { contentRepository } from "@/lib/data";
import { ShareResource } from "@/components/page/ShareResource";
import { languageLabel } from "@/lib/route-utils";
import { contentMetadata } from "@/lib/siteMetadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  return contentMetadata("articles", (await params).slug, "Article");
}

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const article = await contentRepository.getArticleBySlug((await params).slug);
  if (!article) notFound();
  const related = await contentRepository.getRelatedArticles(article.id, 3);

  return (
    <article className="page">
      <div className="content-width">
        <header className="reading-width" style={{ paddingBottom: 38 }}>
          <p className="eyebrow">Article · {article.category.name}</p>
          <h1 className="detail-title">{article.title}</h1>
          {article.subtitle ? (
            <p className="detail-subtitle">{article.subtitle}</p>
          ) : null}
          <AuthorMeta
            author={toEditorialAuthor(article.author)}
            publishedAt={article.publishedAt}
            readingTime={
              article.contentFormat === "pdf"
                ? undefined
                : article.readingTimeMinutes
            }
          />
          <div className="metadata" style={{ marginTop: 18 }}>
            <span>{languageLabel(article.language)}</span>
            <span>{article.topics.map((topic) => topic.name).join(", ")}</span>
          </div>
        </header>
        {article.contentFormat !== "pdf" &&
          !article.coverImage.url.endsWith("/logo-cleryman.png") && (
            <figure
              style={{
                margin: "0 auto 48px",
                width: "min(1020px, var(--content-width))",
              }}
            >
              <Image
                src={article.coverImage.url}
                alt={article.coverImage.alt}
                width={article.coverImage.width}
                height={article.coverImage.height}
                sizes="(max-width: 1020px) 100vw, 1020px"
                style={{ width: "100%", height: "auto", display: "block" }}
                priority
              />
            </figure>
          )}
        <div className="reading-width">
          {article.hasMedia ? (
            <MediaPlaybackGate
              manifestEndpoint={`/articles/${encodeURIComponent(article.slug)}`}
              title={article.title}
              artwork={article.coverImage.url}
              artist={article.author.name}
              kind="audio"
            />
          ) : null}
          {article.contentFormat !== "pdf" ? (
            <div
              className="prose"
              style={{ marginTop: article.hasMedia ? 42 : 0 }}
            >
              <RichText
                blocks={article.body}
                html={article.bodyHtml}
                className=""
              />
            </div>
          ) : article.hasPdf ? (
            <section
              className="surface-panel"
              style={{ marginTop: article.hasMedia ? 42 : 0 }}
            >
              <p className="eyebrow">PDF article</p>
              <h2 style={{ marginTop: 0 }}>
                Read this article in the PDF reader
              </h2>
              <p>{article.excerpt}</p>
              <Link className="button" href={`/articles/${article.slug}/read`}>
                Read PDF article
              </Link>
            </section>
          ) : (
            <p>
              This PDF is currently unavailable.{" "}
              <Link className="text-link" href="/articles">
                Browse articles →
              </Link>
            </p>
          )}
          <div className="rule" />
          {article.author.shortBio && (
            <div className="surface-panel">
              <p className="eyebrow">About the author</p>
              <h2
                style={{
                  margin: "0 0 10px",
                  fontFamily: "var(--heading-font)",
                  fontSize: "2rem",
                  fontWeight: 500,
                }}
              >
                {article.author.name}
              </h2>
              <p style={{ margin: 0, color: "var(--ink-soft)" }}>
                {article.author.shortBio}
              </p>
            </div>
          )}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 12,
              marginTop: 26,
            }}
          >
            {article.hasPdf && article.contentFormat !== "pdf" ? (
              <Link
                className="button--secondary"
                href={`/articles/${article.slug}/read`}
              >
                {article.contentFormat === "written_and_pdf"
                  ? "Read PDF edition"
                  : "Open PDF reader"}
              </Link>
            ) : null}
            <ShareResource title={article.title} label="Share article" />
          </div>
        </div>
        {related.length ? (
          <section style={{ marginTop: 90 }}>
            <div className="section-heading">
              <h2>Continue reading</h2>
              <Link href="/articles">All articles →</Link>
            </div>
            <div className="resource-grid">
              {related.map((item) => (
                <ResourceCard
                  key={item.id}
                  resource={toArticleResource(item)}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: article.title,
          description: article.excerpt,
          datePublished: article.publishedAt,
          image: article.coverImage.url,
          author: { "@type": "Person", name: article.author.name },
          publisher: {
            "@type": "Organization",
            name: "The Complete Clergyman",
          },
        }}
      />
    </article>
  );
}
