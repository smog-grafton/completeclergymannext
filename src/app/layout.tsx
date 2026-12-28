import { ReaderLayout } from "@/components/reader/ReaderLayout";
import type { Metadata, Viewport } from "next";
import { DM_Sans, Libre_Baskerville } from "next/font/google";
import { Footer, SiteHeader } from "@/components/layout";
import { MediaPlaybackProvider } from "@/components/media";
import { headers } from "next/headers";
import { AccountAuthProvider } from "@/components/account/AccountAuthProvider";
import { AuthDialogProvider } from "@/components/account/AuthDialog";
import { VisitTracker } from "@/components/layout/VisitTracker";
import { contentRepository } from "@/lib/data";
import { siteMetadata, technicalSiteFallback } from "@/lib/siteMetadata";
import "./globals.css";

// Site chrome, navigation, metadata, and pages are managed in Laravel. Render
// them at request time so a Vercel build never has to depend on the API being
// reachable or able to sustain a burst of static-generation requests.
export const dynamic = "force-dynamic";

const sans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const editorial = Libre_Baskerville({
  variable: "--font-editorial",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const [metadata, site] = await Promise.all([
    siteMetadata(),
    contentRepository.getSiteConfig().catch(() => technicalSiteFallback),
  ]);
  const title =
    typeof metadata.title === "string" ? metadata.title : site.organizationName;
  return {
    ...metadata,
    title: { default: title, template: `%s | ${site.organizationName}` },
  };
}

export const viewport: Viewport = {
  themeColor: "#a00035",
  colorScheme: "light",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const responses = await Promise.allSettled([
    contentRepository.getSiteConfig(),
    contentRepository.getSocialLinks(),
    contentRepository.getNavigation("primary"),
    contentRepository.getNavigation("features"),
    contentRepository.getNavigation("drawer"),
    contentRepository.getNavigation("footer-explore"),
    contentRepository.getNavigation("footer-features"),
    contentRepository.getNavigation("footer-organisation"),
    contentRepository.getNavigation("footer-account"),
    contentRepository.searchResources("", { limit: 40 }),
    contentRepository.getFooterPages(),
  ]);
  const value = <T,>(index: number, fallback: T): T =>
    responses[index]?.status === "fulfilled"
      ? (responses[index].value as T)
      : fallback;
  const site = value(0, technicalSiteFallback);
  const socialLinks = value(
    1,
    [] as Awaited<ReturnType<typeof contentRepository.getSocialLinks>>,
  );
  const primary = value(
    2,
    undefined as Awaited<ReturnType<typeof contentRepository.getNavigation>>,
  );
  const features = value(
    3,
    undefined as Awaited<ReturnType<typeof contentRepository.getNavigation>>,
  );
  const drawer = value(
    4,
    undefined as Awaited<ReturnType<typeof contentRepository.getNavigation>>,
  );
  const footerExplore = value(
    5,
    undefined as Awaited<ReturnType<typeof contentRepository.getNavigation>>,
  );
  const footerFeatures = value(
    6,
    undefined as Awaited<ReturnType<typeof contentRepository.getNavigation>>,
  );
  const footerOrganisation = value(
    7,
    undefined as Awaited<ReturnType<typeof contentRepository.getNavigation>>,
  );
  const footerAccount = value(
    8,
    undefined as Awaited<ReturnType<typeof contentRepository.getNavigation>>,
  );
  const searchResults = value(
    9,
    [] as Awaited<ReturnType<typeof contentRepository.searchResources>>,
  );
  const managedFooterPages = value(
    10,
    [] as Awaited<ReturnType<typeof contentRepository.getFooterPages>>,
  );
  // Set by the host for each request. Only the two-letter country is used.
  const country = (await headers()).get("x-vercel-ip-country") ?? undefined;
  const brand = {
    name: site.organizationName,
    shortName: site.shortName,
    href: "/",
    logoSrc: site.logoSrc,
    logoAlt: site.logoMarkLabel,
  };
  const footerGroups = [
    { id: "explore", label: "Explore", links: footerExplore?.items ?? [] },
    { id: "features", label: "Features", links: footerFeatures?.items ?? [] },
    {
      id: "organisation",
      label: "Organisation",
      links: footerOrganisation?.items ?? [],
    },
    { id: "account", label: "Account", links: footerAccount?.items ?? [] },
  ];
  for (const page of managedFooterPages) {
    const id = page.group.toLowerCase().replace(/\s+/g, "-");
    const group =
      footerGroups.find((entry) => entry.id === id) ??
      (() => {
        const created = {
          id,
          label: page.group,
          links: [] as NonNullable<typeof footerOrganisation>["items"],
        };
        footerGroups.push(created);
        return created;
      })();
    group.links.push({
      id: page.id,
      label: page.label,
      href: page.href,
      external: false,
    });
  }

  return (
    <html lang="en" className={`${sans.variable} ${editorial.variable}`}>
      <body>
        <AccountAuthProvider>
          <VisitTracker country={country} />
          <MediaPlaybackProvider>
          <AuthDialogProvider>
            <a className="skip-link" href="#main-content">
              Skip to content
            </a>
            <ReaderLayout
              header={
                <SiteHeader
                  key="reader-header"
                  announcement={
                    site.announcement && site.announcement.isVisible
                      ? {
                          id: String(site.announcement.id),
                          message: site.announcement.text,
                          href: site.announcement.href,
                          linkLabel: site.announcement.ctaLabel,
                        }
                      : null
                  }
                  brand={brand}
                  primaryItems={primary?.items}
                  featureItems={features?.items}
                  drawerContent={{
                    utilityItems: drawer?.items,
                    missionHeading: "For the work of ministry",
                    mission: site.footer.missionStatement,
                  }}
                  searchConfig={{
                    label: `Search ${site.organizationName} resources`,
                    placeholder: "Search articles, books, messages, and more",
                    emptyMessage:
                      "Begin with a title, topic, or ministry question.",
                    noResultsMessage: "No resources match that search yet.",
                    items: [
                      {
                        id: "bible-quiz",
                        title: "Bible Quiz",
                        href: "/youth",
                        type: "quiz",
                        excerpt: "Play timed Bible quizzes, learn as you go and win gifts.",
                        keywords: ["quizzes", "kids", "children", "students", "youth", "game", "prize"],
                      },
                      ...searchResults.map((result) => ({
                        id: `${result.type}-${result.id}`,
                        title: result.title,
                        href: result.href,
                        type: result.type.replaceAll("-", " "),
                        excerpt: result.excerpt,
                      })),
                    ],
                  }}
                />
              }
              footer={
                <Footer
                  key="reader-footer"
                  brand={brand}
                  aboutLink={footerOrganisation?.items.find(
                    (item) => item.href === "/about",
                  )}
                  groups={footerGroups}
                  legalLinks={site.footer.legalLinks}
                  mission={site.footer.missionStatement}
                  copyright={site.footer.copyright}
                  socialLinks={socialLinks.map((link) => ({
                    id: link.platform,
                    label: link.label,
                    href: link.href,
                    icon: link.platform as
                      "instagram" | "linkedin" | "youtube" | "x" | "website",
                  }))}
                  newsletter={{
                    eyebrow: "Stay connected",
                    heading: site.footer.newsletterHeading,
                    description: site.footer.newsletterDescription,
                    placeholder: "Your email address",
                    buttonLabel: "Subscribe",
                    successMessage:
                      "Thank you. Your place in the community is reserved.",
                  }}
                />
              }
            >
              {children}
            </ReaderLayout>
          </AuthDialogProvider>
          </MediaPlaybackProvider>
        </AccountAuthProvider>
      </body>
    </html>
  );
}
