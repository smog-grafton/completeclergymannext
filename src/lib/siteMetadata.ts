import type { Metadata } from "next";
import type { SiteConfig } from "@/types";
import { getContentSeo, getSiteSeo, type BackendSeo } from "@/lib/laravelContentRepository";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "https://completeclergyman.org";

/** Infrastructure-only fallback: never substitute editorial content. */
export const technicalSiteFallback: SiteConfig = {
  id: 0, uuid: "technical-site-fallback", status: "published", sortOrder: 0,
  createdAt: "", updatedAt: "", organizationName: "The Complete Clergyman",
  shortName: "Complete Clergyman", domain: siteUrl, logoText: "The Complete Clergyman",
  logoMarkLabel: "Complete Clergyman logo", logoSrc: "/images/logos/logo-cleryman.png",
  description: "", contactEmail: "", contactPhone: "", defaultSeo: {}, currentThemeId: 0,
  footer: { missionStatement: "", logoText: "The Complete Clergyman", copyright: "", legalLinks: [], socialLinks: [], newsletterHeading: "", newsletterDescription: "" },
};

function absoluteBase(value?: string): URL {
  try { return new URL(value || technicalSiteFallback.domain); } catch { return new URL(technicalSiteFallback.domain); }
}

function robots(value?: string): Metadata["robots"] {
  const tokens = (value ?? "index,follow").toLowerCase().split(",");
  return { index: !tokens.includes("noindex"), follow: !tokens.includes("nofollow") };
}

export function metadataFromBackend(seo: BackendSeo, fallbackTitle = technicalSiteFallback.organizationName): Metadata {
  const base = absoluteBase(seo.canonical || technicalSiteFallback.domain);
  const image = seo.openGraph?.image ?? seo.twitter?.image ?? technicalSiteFallback.logoSrc;
  const title = seo.title || fallbackTitle;
  const description = seo.description || undefined;

  return {
    metadataBase: base,
    title,
    description,
    keywords: seo.keywords?.length ? seo.keywords : undefined,
    alternates: seo.canonical ? { canonical: seo.canonical } : undefined,
    robots: robots(seo.robots),
    openGraph: {
      type: seo.openGraph?.type === "article" ? "article" : "website", url: seo.openGraph?.url ?? seo.canonical,
      title: seo.openGraph?.title ?? title, description: seo.openGraph?.description ?? description,
      images: image ? [{ url: image }] : [], siteName: technicalSiteFallback.organizationName, locale: "en_UG",
    },
    twitter: {
      card: seo.twitter?.card === "summary" ? "summary" : "summary_large_image",
      title: seo.twitter?.title ?? title, description: seo.twitter?.description ?? description,
      images: image ? [image] : [],
    },
  };
}

export async function siteMetadata(): Promise<Metadata> {
  try { return metadataFromBackend(await getSiteSeo()); }
  catch { return metadataFromBackend({ title: technicalSiteFallback.organizationName, canonical: technicalSiteFallback.domain, robots: "index,follow" }); }
}

export async function contentMetadata(type: string, slug: string, fallbackTitle: string): Promise<Metadata> {
  try { return metadataFromBackend(await getContentSeo(type, slug), fallbackTitle); }
  catch { return { title: fallbackTitle, robots: { index: false, follow: false } }; }
}
