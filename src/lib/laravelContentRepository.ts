/* The Laravel JSON boundary is intentionally decoded in this adapter. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import type {
  Advertisement,
  AdvertisementPlacement,
  ArticleWithRelations,
  Author,
  BookCategory,
  BookWithRelations,
  ClergyQuestionWithRelations,
  CommunityOffering,
  ContentRepository,
  DonationCampaign,
  EventWithRelations,
  FooterPage,
  Hymn,
  MessageWithRelations,
  MonthlyTheme,
  NavigationMenu,
  NavigationMenuKey,
  PageResult,
  PodcastWithRelations,
  PrayerRequest,
  QuizSummary,
  RecentResource,
  RegistrationPrompt,
  RichTextBlock,
  SearchResult,
  SitePage,
  TeamMember,
} from "@/types";
import { decodeEditorialEntities, plainTextFromHtml, safeRichHtml } from "@/lib/editorialContent";

type Relation = { id?: number; name: string; slug: string; role?: string; bio?: string; photo?: string | null };
type ApiCollection<T> = { data: T[]; meta: { current_page: number; per_page: number; total: number; last_page: number } };
type ApiPage = { id: number; slug: string; title: string; navigationLabel?: string; eyebrow?: string | null; excerpt?: string | null; body?: string | null; featuredImage?: { url: string; alt?: string } | null; seo?: Record<string, string>; publishedAt?: string; updatedAt?: string; sections?: Array<{ id: number; key: string; title?: string; content?: { eyebrow?: string; description?: string; body_html?: string }; sortOrder: number }> };
type ApiAboutPage = { page: ApiPage; section: { key: string; navigation: Array<{ id: number; label: string; slug: string | null; href: string; sortOrder: number }> } };
type ApiSettings = { data: Record<string, unknown> };
export type BackendSeo = {
  title?: string;
  description?: string;
  keywords?: string[];
  canonical?: string;
  robots?: string;
  openGraph?: { title?: string; description?: string; image?: string | null; type?: string; url?: string };
  twitter?: { title?: string; description?: string; image?: string | null; card?: "summary" | "summary_large_image" };
};
export type LaravelApiErrorCategory = "bad-request" | "unauthenticated" | "forbidden" | "not-found" | "conflict" | "validation" | "rate-limited" | "server-error" | "unavailable" | "network" | "timeout" | "invalid-response";
export type LaravelValidationErrors = Record<string, string[]>;

const apiBase = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
const placeholderImage = "/images/logos/logo-cleryman.png";
const stableDate = "2026-01-05T08:00:00.000Z";
const stamp = (id: number, date?: string) => ({ id, uuid: `laravel-${id}`, status: "published" as const, sortOrder: id, createdAt: date ?? stableDate, updatedAt: date ?? stableDate });
const image = (url?: string | null, alt = "Complete Clergyman resource") => ({ id: url ?? `placeholder-${alt}`, url: url ?? placeholderImage, alt, width: 1774, height: 887 });

export class LaravelApiError extends Error {
  constructor(
    public readonly path: string,
    public readonly status: number | null,
    public readonly category: LaravelApiErrorCategory,
    public readonly requestId?: string,
    public readonly safeMessage?: string,
    public readonly validationErrors?: LaravelValidationErrors,
  ) {
    super(`Laravel API ${category}${status ? ` (${status})` : ""} for ${path}`);
    this.name = "LaravelApiError";
  }
}

function categoryForStatus(status: number): LaravelApiErrorCategory {
  if (status === 400) return "bad-request";
  if (status === 401) return "unauthenticated";
  if (status === 403) return "forbidden";
  if (status === 404) return "not-found";
  if (status === 409) return "conflict";
  if (status === 422) return "validation";
  if (status === 429) return "rate-limited";
  if ([502, 503, 504].includes(status)) return "unavailable";
  if (status >= 500) return "server-error";
  return "bad-request";
}

function validationErrors(value: unknown): LaravelValidationErrors | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).flatMap(([field, messages]) => Array.isArray(messages) && messages.every((message) => typeof message === "string") ? [[field, messages] as const] : []);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

export function richTextBlocksFromHtml(value?: string): RichTextBlock[] {
  const html = safeRichHtml(value);
  if (!html) return [];
  const matches = html.matchAll(/<(h[2-4]|p|blockquote|ul|ol)[^>]*>([\s\S]*?)<\/\1>/gi);
  const output: RichTextBlock[] = [];
  for (const match of matches) {
    const tag = match[1].toLowerCase();
    const text = decodeEditorialEntities(match[2].replace(/<[^>]+>/g, "")).trim();
    if (tag.startsWith("h")) output.push({ type: "heading", level: (tag === "h2" ? 2 : 3), text });
    else if (tag === "blockquote") output.push({ type: "quote", text });
    else if (tag === "ul" || tag === "ol") output.push({ type: "list", items: [...match[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((item) => decodeEditorialEntities(item[1].replace(/<[^>]+>/g, "")).trim()) });
    else output.push({ type: "paragraph", text });
  }
  return output.length ? output : [{ type: "paragraph", text: plainTextFromHtml(html) }];
}

const htmlBlocks = richTextBlocksFromHtml;

function toAuthor(item?: Relation): Author {
  return { ...stamp(item?.id ?? 0), slug: item?.slug ?? "complete-clergyman", name: item?.name ?? "Complete Clergyman", role: item?.role ?? "Contributor", shortBio: plainTextFromHtml(item?.bio), biography: htmlBlocks(item?.bio), portrait: item?.photo ? image(item.photo, item.name) : undefined, socialLinks: [], isClergy: true, specialties: [] };
}
const toTopic = (item: Relation) => ({ ...stamp(item.id ?? 0), slug: item.slug, name: item.name, description: "" });
const toCategory = (item?: Relation) => ({ ...stamp(item?.id ?? 0), slug: item?.slug ?? "resources", name: item?.name ?? "Resources", description: "" });
const pageResult = <T, U>(source: ApiCollection<T>, map: (item: T) => U): PageResult<U> => ({ data: source.data.map(map), meta: { page: source.meta.current_page, perPage: source.meta.per_page, total: source.meta.total, totalPages: source.meta.last_page, hasMore: source.meta.current_page < source.meta.last_page, nextPage: source.meta.current_page < source.meta.last_page ? source.meta.current_page + 1 : null } });

/** Used for any field the CMS record leaves empty, or until the record exists. */
const registrationPromptDefaults: RegistrationPrompt = {
  enabled: true,
  delaySeconds: 60,
  repeatAfterDays: 30,
  heading: "Create your free account",
  text: "Build a personal library, return to the page where you stopped reading, and keep track of the events you have registered for.",
  buttonLabel: "Create account",
};

function toRegistrationPrompt(value: unknown): RegistrationPrompt {
  const stored = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const text = (key: "heading" | "text" | "buttonLabel") => typeof stored[key] === "string" && stored[key].trim() ? stored[key].trim() : registrationPromptDefaults[key];
  // Filament stores numeric inputs as strings, so coerce before validating.
  const count = (key: "delaySeconds" | "repeatAfterDays") => Number(stored[key]) > 0 ? Number(stored[key]) : registrationPromptDefaults[key];
  return {
    enabled: typeof stored.enabled === "boolean" ? stored.enabled : registrationPromptDefaults.enabled,
    delaySeconds: count("delaySeconds"),
    repeatAfterDays: count("repeatAfterDays"),
    heading: text("heading"),
    text: text("text"),
    buttonLabel: text("buttonLabel"),
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!apiBase) throw new Error("NEXT_PUBLIC_API_URL is required. Configure the Laravel API origin before starting the frontend.");
  let response: Response;
  try {
    response = await fetch(`${apiBase}/api/v1${path}`, { ...init, headers: { Accept: "application/json", ...(init?.headers ?? {}) }, next: { revalidate: 60 } });
  } catch (error) {
    const category: LaravelApiErrorCategory = error instanceof DOMException && error.name === "AbortError" ? "timeout" : "network";
    console.error("Laravel API network failure", { path, category, message: error instanceof Error ? error.message : "Unknown network error" });
    throw new LaravelApiError(path, null, category);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    const category = categoryForStatus(response.status);
    const body = contentType.includes("application/json")
      ? await response.json().catch(() => null) as { message?: unknown; request_id?: unknown; errors?: unknown } | null
      : null;
    const requestId = typeof body?.request_id === "string" ? body.request_id : response.headers.get("x-request-id") ?? undefined;
    const safeMessage = typeof body?.message === "string" ? body.message : undefined;
    const errors = validationErrors(body?.errors);
    console.error("Laravel API response failure", { path, status: response.status, contentType, category, requestId, validationErrors: errors });
    throw new LaravelApiError(path, response.status, category, requestId, safeMessage, errors);
  }
  if (!contentType.includes("application/json")) {
    console.error("Laravel API invalid content type", { path, status: response.status, contentType, category: "invalid-response" });
    throw new LaravelApiError(path, response.status, "invalid-response");
  }
  try {
    return await response.json() as T;
  } catch {
    console.error("Laravel API invalid JSON", { path, status: response.status, contentType, category: "invalid-response" });
    throw new LaravelApiError(path, response.status, "invalid-response");
  }
}

export async function getSiteSeo(): Promise<BackendSeo> {
  return (await request<{ data: BackendSeo }>("/seo")).data;
}

export async function getContentSeo(type: string, slug: string): Promise<BackendSeo> {
  return (await request<{ data: BackendSeo }>(`/seo/${encodeURIComponent(type)}/${encodeURIComponent(slug)}`)).data;
}

function asSiteConfig(value: unknown): ContentRepository extends { getSiteConfig(): Promise<infer T> } ? T : never {
  if (!value || typeof value !== "object") throw new Error("The site configuration response did not contain a public site contract.");
  const site = value as Record<string, unknown>;
  if (typeof site.organizationName !== "string" || typeof site.domain !== "string" || !site.footer || !site.defaultSeo) {
    throw new Error("The site configuration response is incomplete.");
  }
  return site as unknown as ContentRepository extends { getSiteConfig(): Promise<infer T> } ? T : never;
}

export const publicQuery = (filters: object) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    const apiKey = key === "query" ? "q" : key === "perPage" ? "per_page" : key === "upcomingOnly" ? "upcoming_only" : key;
    const apiValue = typeof value === "boolean" ? (value ? "1" : "0") : String(value);
    params.set(apiKey, apiValue);
  });
  return params.size ? `?${params}` : "";
};

const hasMedia = (item: any) => Boolean(item.media && (item.media.locked || item.media.primarySourceId || item.media.sources?.length));
const toArticle = (item: any): ArticleWithRelations => ({ ...stamp(item.id, item.publishedAt), slug: item.slug, title: item.title, subtitle: item.subtitle, excerpt: plainTextFromHtml(item.excerpt), body: htmlBlocks(item.body), bodyHtml: item.body ? safeRichHtml(item.body) : undefined, coverImage: image(item.heroImage, item.heroImageAlt ?? item.title), authorId: item.author?.id ?? 0, categoryId: item.category?.id ?? 0, topicIds: (item.topics ?? []).map((entry: Relation) => entry.id ?? 0), language: item.language ?? "en", publishedAt: item.publishedAt ?? stableDate, contentFormat: item.contentFormat ?? "written", hasPdf: Boolean(item.hasPdf), pdfPageCount: item.pdfPageCount ?? undefined, pdfFlipbookEnabled: Boolean(item.pdfFlipbookEnabled), audio: item.audioUrl ? { url: item.audioUrl, durationSeconds: item.audioDurationSeconds ?? 0 } : undefined, hasMedia: hasMedia(item), featured: Boolean(item.isFeatured), readingTimeMinutes: item.readingTimeMinutes ?? 3, relatedArticleIds: [], seo: item.seo ?? {}, author: toAuthor(item.author), category: toCategory(item.category), topics: (item.topics ?? []).map(toTopic) });
const toMessage = (item: any): MessageWithRelations => ({ ...stamp(item.id, item.publishedAt), slug: item.slug, title: item.title, excerpt: plainTextFromHtml(item.excerpt), body: htmlBlocks(item.body), bodyHtml: item.body ? safeRichHtml(item.body) : undefined, coverImage: image(item.thumbnail, item.title), authorId: item.author?.id ?? 0, themeId: item.theme?.id, topicIds: (item.topics ?? []).map((entry: Relation) => entry.id ?? 0), language: item.language ?? "en", kind: item.kind ?? "teaching", publishedAt: item.publishedAt ?? stableDate, video: item.videoUrl ? { url: item.videoUrl, provider: "other" } : undefined, audio: item.audioUrl ? { url: item.audioUrl, durationSeconds: Number.parseInt(item.duration ?? "0", 10) } : undefined, hasMedia: hasMedia(item), mediaKind: (item.media?.sources ?? []).some((source: any) => source.provider || source.type === "youtube" || source.type === "vimeo" || source.type === "embed" || String(source.mimeType ?? "").startsWith("video/")) ? "video" : "audio", featured: Boolean(item.isFeatured), readingTimeMinutes: item.readingTimeMinutes ?? 4, seo: item.seo ?? {}, author: toAuthor(item.author), theme: item.theme ? { ...stamp(item.theme.id ?? item.id), slug: item.theme.slug, title: item.theme.name, eyebrow: "Monthly theme", introduction: "", description: "", startDate: stableDate, endDate: stableDate, isCurrent: false, topicIds: [] } : undefined, topics: (item.topics ?? []).map(toTopic) });
const toBook = (item: any): BookWithRelations => ({ ...stamp(item.id, item.publishedAt), slug: item.slug, title: item.title, subtitle: item.subtitle, shortDescription: plainTextFromHtml(item.description), description: htmlBlocks(item.description), descriptionHtml: item.description ? safeRichHtml(item.description) : undefined, coverImage:item.cover ? image(item.cover, item.coverAlt ?? item.title) : undefined, coverDesign: item.coverDesign ?? { background: "#26384a", accent: "#c48b00", ink: "#f6f5f1", motif: "column" }, authorIds: (item.authors ?? []).map((entry: Relation) => entry.id ?? 0), categoryIds: (item.categories ?? []).map((entry: Relation) => entry.id ?? 0), topicIds: (item.topics ?? []).map((entry: Relation) => entry.id ?? 0), language: item.language ?? "en", publishedAt: item.publishedAt ?? stableDate, price: { amount: Number(item.price ?? 0), currency: item.currency ?? "UGX" }, accessType: item.accessType ?? "free", reader: item.reader, previewUrl:item.previewUrl??undefined, formats: [...(item.formats ?? [{ kind: "online-reader", label: "Online reader", isAvailable: true, sampleAvailable: true }]).filter((format: any) => format.kind !== "audio"), ...(item.hasAudio ? [{kind:"audio",label:"Audiobook",isAvailable:true}] : [])].map((format: any) => ({ ...format, isAvailable: Boolean(format.isAvailable), fileUrl: format.kind === "audio" ? item.audioUrl ?? format.fileUrl : format.kind === "flipbook" ? (item.reader?.flipbookEnabled ? `/books/${item.slug}/read?format=flipbook` : undefined) : format.fileUrl })), isbn: item.isbn, pageCount: item.pageCount ?? 0, chapters: (item.chapters ?? []).map((chapter: any) => ({ id: chapter.id, uuid: `chapter-${chapter.id}`, slug: chapter.slug ?? `chapter-${chapter.number}`, number: chapter.number, title: chapter.title, summary: plainTextFromHtml(chapter.summary), body: htmlBlocks(chapter.body), bodyHtml: chapter.body ? safeRichHtml(chapter.body) : undefined, startPage: chapter.startPage ?? undefined, endPage: chapter.endPage ?? undefined, estimatedReadingMinutes: chapter.estimatedReadingMinutes ?? 5, isSample: Boolean(chapter.isSample), audio: chapter.audioUrl ? { url: chapter.audioUrl, durationSeconds: chapter.audioDurationSeconds ?? 0, narrator: chapter.audioNarrator ?? "Complete Clergyman" } : undefined })), featured: Boolean(item.isFeatured), hasMedia: Boolean(item.hasAudio), relatedBookIds: [], seo: item.seo ?? {}, authors: (item.authors ?? []).map(toAuthor), categories: (item.categories ?? []).map((entry: Relation) => ({ ...stamp(entry.id ?? 0), slug: entry.slug, name: entry.name, description: "" })), topics: (item.topics ?? []).map(toTopic) });
const toPodcast = (item: any): PodcastWithRelations => ({ ...stamp(item.id, item.publishedAt), slug: item.slug, showTitle: item.podcastName, accessType:item.accessType, price:item.price!=null?{amount:Number(item.price),currency:item.currency??"UGX"}:undefined, nextEpisode:item.nextEpisode, episodeNumber: item.episodeNumber ?? 0, title: item.title, description: plainTextFromHtml(item.excerpt ?? item.description), showNotes: htmlBlocks(item.description), showNotesHtml: item.description ? safeRichHtml(item.description) : undefined, artwork: image(item.cover, item.title), hostAuthorId: item.author?.id ?? 0, guestName: item.guestName, guestRole: item.guestRole, topicIds: (item.topics ?? []).map((entry: Relation) => entry.id ?? 0), language: "en", publishedAt: item.publishedAt ?? stableDate, durationSeconds: item.durationSeconds ?? 0, episodeFormat: item.media?.sources?.some((s:any)=>!s.isPreview && s.kind==="audio") && item.media?.sources?.some((s:any)=>!s.isPreview && s.kind==="video")?"both":item.media?.sources?.find((s:any)=>!s.isPreview)?.kind??item.episodeFormat, sourceType: item.sourceType, mediaUrl: item.mediaUrl, embedUrl: item.embedUrl, youtubeUrl: item.youtubeUrl ?? "", trailerUrl: item.trailerUrl, youtubeVideoId: item.youtubeVideoId ?? "", qrDestination: item.qrDestination ?? `/podcasts/${item.slug}`, featured: Boolean(item.isFeatured), hasMedia: hasMedia(item), seo: item.seo ?? {}, host: toAuthor(item.author), topics: (item.topics ?? []).map(toTopic) });
const toAnswer = (item: any): ClergyQuestionWithRelations => ({ ...stamp(item.id, item.publishedAt), status: "approved", slug: item.slug, question: item.title, shortQuestion: item.title, excerpt: plainTextFromHtml(item.excerpt), answer: htmlBlocks(item.answer), answerHtml: item.answer ? safeRichHtml(item.answer) : undefined, categoryId: item.category?.id ?? 0, topicIds: (item.topics ?? []).map((entry: Relation) => entry.id ?? 0), submittedBy: "A reader", submittedCountry: "Uganda", answeredByAuthorId: item.author?.id, hasMedia: hasMedia(item), answerFormat: item.answerFormat ?? "written", video: item.videoUrl ? { url: item.videoUrl, provider: item.videoSourceType === "youtube" ? "youtube" : "other" } : undefined, askedAt: item.publishedAt ?? stableDate, publishedAt: item.publishedAt, featured: Boolean(item.isFeatured), seo: item.seo ?? {}, answeredBy: toAuthor(item.author), category: toCategory(item.category), topics: (item.topics ?? []).map(toTopic) });
const toEvent = (item: any): EventWithRelations => ({ ...stamp(item.id, item.startsAt), status: item.registrationOpen ? (item.placesLeft === 0 ? "full" : "open") : "closed", slug: item.slug, title: item.title, shortDescription: plainTextFromHtml(item.summary), description: htmlBlocks(item.description), descriptionHtml: item.description ? safeRichHtml(item.description) : undefined, image: image(item.image, item.title), startsAt: item.startsAt ?? stableDate, endsAt: item.endsAt ?? item.startsAt ?? stableDate, city: item.city ?? "", country: item.country ?? "", venue: item.locationName ?? "", address: item.locationAddress ?? "", capacity: item.capacity, price: item.price != null ? { amount: Number(item.price), currency: item.currency ?? "USD" } : undefined, registrationOpen: Boolean(item.registrationOpen), ticketSalesEnabled: Boolean(item.ticketSalesEnabled), ticketInstructions: item.ticketInstructions, placesLeft: item.placesLeft, meetingUrl: item.meetingUrl ?? undefined, registeredCount: item.capacity && item.placesLeft != null ? item.capacity - item.placesLeft : 0, organiser: item.organiser ?? "Complete Clergyman", contact: { name: item.contact?.name ?? "", email: item.contact?.email ?? "", phone: item.contact?.phone ?? "" }, featured: Boolean(item.isFeatured), topicIds: (item.topics ?? []).map((entry: Relation) => entry.id ?? 0), seo: item.seo ?? {}, topics: (item.topics ?? []).map(toTopic) });
const toPrayer = (item: any): PrayerRequest => ({ ...stamp(item.id, item.createdAt), status: "approved", title: item.title, category: item.category, publicDisplayName: item.publicDisplayName ?? (item.isAnonymous ? "Anonymous" : "Community member"), country: item.country ?? "", district: item.district, request: item.request, isAnonymous: Boolean(item.isAnonymous), prayerCount: item.prayerCount ?? 0, submittedAt: item.createdAt ?? stableDate, approvedAt: item.approvedAt });
const toPage = (item: ApiPage, navigation: SitePage["sectionSubnav"] = undefined): SitePage => ({ ...stamp(item.id, item.updatedAt ?? item.publishedAt), slug: item.slug, eyebrow: item.eyebrow ?? undefined, title: item.title, excerpt: plainTextFromHtml(item.excerpt ?? undefined), description: plainTextFromHtml(item.excerpt ?? undefined), body: htmlBlocks(item.body ?? undefined), bodyHtml: item.body ? safeRichHtml(item.body) : undefined, sections: (item.sections ?? []).map((section) => ({ id: String(section.id), key: section.key, eyebrow: section.content?.eyebrow, title: section.title, description: section.content?.description, body: htmlBlocks(section.content?.body_html), sortOrder: section.sortOrder })), sectionSubnav: navigation, seo: item.seo ?? {} });
const toAboutPage = (item: ApiAboutPage): SitePage => toPage(item.page, item.section.navigation.map((entry) => ({ id: String(entry.id), label: entry.label, href: entry.href, external: false })));

export const laravelContentRepository: ContentRepository = {
  async getSiteConfig() { return asSiteConfig((await request<{ data: unknown }>("/site")).data); },
  async getSocialLinks() { const links = (await request<ApiSettings>("/settings")).data["site.social"] as Array<{ platform: string; label: string; url: string; enabled?: boolean }> | undefined; return (links ?? []).filter((link) => link.enabled !== false && Boolean(link.url)).map((link) => ({ platform: link.platform as "instagram" | "youtube" | "x" | "linkedin" | "website", label: link.label, href: link.url })); },
  async getNavigation(key: NavigationMenuKey) { const response = await request<{ data: { id: number; name: string; items: Array<{ id: number; label: string; description?: string; url: string; target: string; children?: any[] }> } }>(`/navigation/${key}`); const items = (entries: any[]): NavigationMenu["items"] => entries.map((entry) => ({ id: String(entry.id), label: entry.label, description: entry.description, href: entry.url, external: entry.target === "_blank", children: entry.children?.length ? items(entry.children) : undefined })); return { ...stamp(response.data.id), key, label: response.data.name, items: items(response.data.items) }; },
  async getSitePageBySlug(slug) { return toPage((await request<{ data: ApiPage }>(`/pages/${encodeURIComponent(slug)}`)).data); },
  async getFooterPages() { return (await request<{ data: Array<{ id: number; label: string; slug: string; group: string; href: string; sortOrder: number }> }>("/pages/footer")).data.map((page): FooterPage => ({ ...page, id: String(page.id) })); },
  async getAuthors() { return (await request<{ data: Relation[] }>("/catalog/authors")).data.map(toAuthor); },
  async getAuthorBySlug(slug) { return toAuthor((await request<{ data: Relation }>(`/catalog/authors/${slug}`)).data); },
  async getThemes() { return (await request<{ data: any[] }>("/monthly-themes")).data.map(toTheme); },
  async getThemeBySlug(slug) { try { return toTheme((await request<{ data: any }>(`/monthly-themes/${slug}`)).data); } catch { return undefined; } },
  async getCurrentTheme() { return (await this.getThemes()).find((item) => item.isCurrent); },
  async getArticles(filters = {}) { return pageResult(await request<ApiCollection<any>>(`/articles${publicQuery(filters)}`), toArticle); },
  async getArticleBySlug(slug) { return toArticle((await request<{ data: any }>(`/articles/${slug}`)).data); },
  async getFeaturedArticle() { return (await this.getArticles({ featured: true, perPage: 1 })).data[0]; },
  async getRelatedArticles(id, limit = 3) { return (await this.getArticles({ perPage: limit + 1 })).data.filter((item) => item.id !== id).slice(0, limit); },
  async getMessages(filters = {}) { return pageResult(await request<ApiCollection<any>>(`/messages${publicQuery(filters)}`), toMessage); },
  async getMessageBySlug(slug) { return toMessage((await request<{ data: any }>(`/messages/${slug}`)).data); },
  async getBooks(filters = {}) { return pageResult(await request<ApiCollection<any>>(`/books${publicQuery(filters)}`), toBook); },
  async getBookBySlug(slug) { return toBook((await request<{ data: any }>(`/books/${slug}`)).data); },
  async getRelatedBooks(id, limit = 4) { return (await this.getBooks({ perPage: limit + 1 })).data.filter((item) => item.id !== id).slice(0, limit); },
  async getBookCategories() { return (await request<{ data: Array<{ id: number; slug: string; name: string; description?: string }> }>("/catalog/book-categories")).data.map((item): BookCategory => ({ ...stamp(item.id), slug: item.slug, name: item.name, description: item.description ?? "" })); },
  async getHymns(filters = {}) { return pageResult(await request<ApiCollection<Hymn & { media?: unknown }>>(`/hymns${publicQuery(filters)}`), (item) => ({ ...item, hasMedia: Boolean((item as any).media && ((item as any).media.locked || (item as any).media.primarySourceId || (item as any).media.sources?.length)) })); },
  async getHymnBySlug(slug) { const item = (await request<{ data: Hymn & { media?: unknown } }>(`/hymns/${slug}`)).data; return { ...item, hasMedia: Boolean((item as any).media && ((item as any).media.locked || (item as any).media.primarySourceId || (item as any).media.sources?.length)) }; },
  async getPodcasts(filters = {}) { return pageResult(await request<ApiCollection<any>>(`/podcasts${publicQuery(filters)}`), toPodcast); },
  async getPodcastBySlug(slug) { return toPodcast((await request<{ data: any }>(`/podcasts/${slug}`)).data); },
  async getClergyQuestions(filters = {}) { return pageResult(await request<ApiCollection<any>>(`/ask${publicQuery(filters)}`), toAnswer); },
  async getClergyQuestionBySlug(slug) { return toAnswer((await request<{ data: any }>(`/ask/${slug}`)).data); },
  async getPrayerRequests(filters = {}) { return pageResult(await request<ApiCollection<any>>(`/prayer-requests${publicQuery(filters)}`), toPrayer); },
  async getEvents(filters = {}) { return pageResult(await request<ApiCollection<any>>(`/events${publicQuery(filters)}`), toEvent); },
  async getEventBySlug(slug) { return toEvent((await request<{ data: any }>(`/events/${slug}`)).data); },
  async getAdvertisements(placement: AdvertisementPlacement) { return (await request<{ data: any[] }>(`/advertisements?placement=${placement}`)).data.map((item): Advertisement => ({ ...stamp(item.id), title: item.title, advertiser: item.advertiser ?? "", desktopImage: image(item.desktopImage, item.altText ?? item.title), mobileImage: image(item.mobileImage, item.altText ?? item.title), altText: item.altText ?? item.title, destinationUrl: item.destinationUrl ?? "/", placement, activeFrom: stableDate, isActive: true, order: item.sortOrder ?? 0 })); },
  async getTeamMembers() { return (await request<{ data: any[] }>("/team")).data.map((item): TeamMember => ({ ...stamp(item.id), slug: item.slug, name: item.name, role: item.role ?? "", shortBio: item.shortBio ?? "", biography: htmlBlocks(item.biography), photo: item.photo ? image(item.photo, item.name) : undefined, socialLinks: item.socialLinks ?? [], location: item.location })); },
  async getDonationCampaign() { return (await request<ApiSettings>("/settings")).data["donation.campaign"] as DonationCampaign; },
  async getCommunityOffering() { return (await request<ApiSettings>("/settings")).data["community.offering"] as CommunityOffering; },
  async getRegistrationPrompt() { return toRegistrationPrompt((await request<ApiSettings>("/settings")).data["site.registration_prompt"]); },
  async getQuizzes() { return (await request<{ data: QuizSummary[] }>("/quizzes")).data; },
  async getAboutOverview() { return toAboutPage((await request<{ data: ApiAboutPage }>("/pages/about")).data); },
  async getAboutPage(slug) { return toAboutPage((await request<{ data: ApiAboutPage }>(`/pages/about/${encodeURIComponent(slug)}`)).data); },
  async getRecentResources(limit = 8) {
    const names = ["articles", "messages", "podcasts", "answers"] as const;
    const results = await Promise.allSettled([
      this.getArticles({ perPage: limit }),
      this.getMessages({ perPage: limit }),
      this.getPodcasts({ perPage: limit }),
      this.getClergyQuestions({ perPage: limit }),
    ]);
    results.forEach((result, index) => {
      if (result.status === "rejected") console.error("Homepage recent-resources feed failure", { source: names[index], error: result.reason instanceof Error ? result.reason.message : "Unknown error" });
    });
    const firstFailure = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (firstFailure && results.every((result) => result.status === "rejected")) throw firstFailure.reason;

    const articles = results[0].status === "fulfilled" ? results[0].value : { data: [] };
    const messages = results[1].status === "fulfilled" ? results[1].value : { data: [] };
    const podcasts = results[2].status === "fulfilled" ? results[2].value : { data: [] };
    const answers = results[3].status === "fulfilled" ? results[3].value : { data: [] };
    return [...articles.data.map((item): RecentResource => ({ type: "article", title: item.title, excerpt: item.excerpt, href: `/articles/${item.slug}`, image: item.coverImage, publishedAt: item.publishedAt, authorName: item.author.name, resourceId: item.id })), ...messages.data.map((item): RecentResource => ({ type: "message", title: item.title, excerpt: item.excerpt, href: `/messages/${item.slug}`, image: item.coverImage, publishedAt: item.publishedAt, authorName: item.author.name, resourceId: item.id })), ...podcasts.data.map((item): RecentResource => ({ type: "podcast", title: item.title, excerpt: item.description, href: `/podcasts/${item.slug}`, image: item.artwork, publishedAt: item.publishedAt, authorName: item.host.name, resourceId: item.id })), ...answers.data.map((item): RecentResource => ({ type: "clergy-answer", title: item.shortQuestion, excerpt: item.excerpt, href: `/ask-the-clergy/${item.slug}`, publishedAt: item.publishedAt, authorName: item.answeredBy?.name, resourceId: item.id }))].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")).slice(0, limit);
  },
  async searchResources(search, filters = {}) { if (search.trim().length < 2) return []; const response = await request<{ data: Record<string, Array<{ id: number; type: SearchResult["type"]; title: string; excerpt: string; href: string }>> }>(`/search?q=${encodeURIComponent(search)}&per_type=${filters.limit ?? 10}`); return Object.values(response.data).flatMap((items) => Array.isArray(items) ? items.map((item): SearchResult => ({ ...item, uuid: `search-${item.id}`, matchedTerms: search.toLowerCase().split(/\s+/).filter(Boolean) })) : []).filter((item) => !filters.types?.length || filters.types.includes(item.type)).slice(0, filters.limit ?? 36); },
};

function toTheme(item: any): MonthlyTheme {
  return { ...stamp(item.id), slug: item.slug, title: item.title, eyebrow: item.eyebrow ?? "Monthly theme", introduction: item.introduction ?? item.description ?? "", description: item.description ?? "", startDate: item.startsAt ?? stableDate, endDate: item.endsAt ?? stableDate, isCurrent: Boolean(item.isCurrent), heroImage: item.image ? image(item.image, item.title) : undefined, topicIds: [] };
}
