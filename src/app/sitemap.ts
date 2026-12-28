import type { MetadataRoute } from "next";
import { contentRepository } from "@/lib/data";
import { technicalSiteFallback } from "@/lib/siteMetadata";

// The sitemap is content-driven, so build it from the current Laravel data at
// request time instead of contacting the API during a Vercel deployment.
export const dynamic = "force-dynamic";

async function allEventsForSitemap() {
  const all = [];
  let page = 1;
  do {
    const result = await contentRepository.getEvents({ upcomingOnly: false, perPage: 48, page });
    all.push(...result.data);
    if (!result.meta.hasMore) return all;
    page += 1;
  } while (page <= 100);
  return all;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
  const [site, articles, messages, books, podcasts, answers, events, about] = await Promise.all([
    contentRepository.getSiteConfig(),
    contentRepository.getArticles({ perPage: 100 }),
    contentRepository.getMessages({ perPage: 100 }),
    contentRepository.getBooks({ perPage: 100 }),
    contentRepository.getPodcasts({ perPage: 100 }),
    contentRepository.getClergyQuestions({ perPage: 100 }),
    allEventsForSitemap(),
    contentRepository.getAboutOverview(),
  ]);
  const base = site.domain.replace(/\/$/, "");
  const entry = (path: string, lastModified?: string) => ({ url: base + path, lastModified: lastModified ? new Date(lastModified) : new Date() });

  return [
    entry("/"), entry("/about"), entry("/articles"), entry("/messages"), entry("/books"), entry("/podcasts"), entry("/ask-the-clergy"), entry("/events"), entry("/youth"), entry("/prayer-wall"), entry("/give"),
    ...(about?.sectionSubnav ?? []).filter((page) => page.href !== "/about").map((page) => entry(page.href)),
    ...articles.data.map((article) => entry("/articles/" + article.slug, article.updatedAt)),
    ...messages.data.map((message) => entry("/messages/" + message.slug, message.updatedAt)),
    ...books.data.map((book) => entry("/books/" + book.slug, book.updatedAt)),
    ...podcasts.data.map((podcast) => entry("/podcasts/" + podcast.slug, podcast.updatedAt)),
    ...answers.data.map((answer) => entry("/ask-the-clergy/" + answer.slug, answer.updatedAt)),
    ...events.map((event) => entry("/events/" + event.slug, event.updatedAt)),
  ];
  } catch {
    const base = technicalSiteFallback.domain.replace(/\/$/, "");
    return ["/", "/about", "/articles", "/messages", "/books", "/podcasts", "/ask-the-clergy", "/events", "/prayer-wall", "/give"].map((path) => ({ url: base + path }));
  }
}
