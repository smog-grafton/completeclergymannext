import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageIntro } from "@/components/page/PageIntro";
import { RichText } from "@/components/page/RichText";
import { contentRepository } from "@/lib/data";
import { LaravelApiError } from "@/lib/laravelContentRepository";
import { contentMetadata } from "@/lib/siteMetadata";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return contentMetadata("pages", slug, "Page");
}

export default async function StandardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const page = await contentRepository.getSitePageBySlug(slug);
    if (!page) notFound();
    return <section className="page"><div className="reading-width legal-copy"><PageIntro eyebrow={page.eyebrow} title={page.title} description={page.description} /><RichText blocks={page.body} html={page.bodyHtml} /></div></section>;
  } catch (error) {
    if (error instanceof LaravelApiError && error.category === "not-found") notFound();
    throw error;
  }
}
