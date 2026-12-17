import type { Metadata } from "next";
import Image from "@/components/media/EditorialImage";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShareResource } from "@/components/page/ShareResource";
import { JsonLd } from "@/components/page/JsonLd";
import { PodcastPlaybackGate } from "@/components/page/PodcastPlaybackGate";
import { RichText } from "@/components/page/RichText";
import { contentRepository } from "@/lib/data";
import { dateLabel, durationLabel } from "@/lib/route-utils";
import { contentMetadata } from "@/lib/siteMetadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  return contentMetadata("podcasts", (await params).slug, "Podcast");
}

export default async function PodcastDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const podcast = await contentRepository.getPodcastBySlug((await params).slug);
  if (!podcast) notFound();
  const trailerUrl = podcast.trailerUrl;
  return (
    <article className="page">
      <div className="content-width">
        <div className="two-column-detail episode-detail">
          <aside className="sticky-column">
            <Image
              src={podcast.artwork.url}
              alt={podcast.artwork.alt}
              width={podcast.artwork.width}
              height={podcast.artwork.height}
              sizes="(max-width: 767px) 100vw, 34vw"
              style={{ width: "100%", height: "auto", display: "block" }}
            />
            <div className="surface-panel" style={{ marginTop: 18 }}>
              <p className="eyebrow">
                {podcast.episodeNumber
                  ? "Episode " + podcast.episodeNumber
                  : "Podcast"}
              </p>
              <p style={{ margin: 0 }}>
                {podcast.hasMedia && podcast.durationSeconds > 0
                  ? durationLabel(podcast.durationSeconds) + " · "
                  : ""}
                {dateLabel(podcast.publishedAt)}
              </p>
            </div>
          </aside>
          <div>
            <p className="eyebrow">{podcast.showTitle}</p>
            <h1 className="detail-title">{podcast.title}</h1>
            <p className="detail-subtitle">{podcast.description}</p>
            <div className="metadata">
              <span>Hosted by {podcast.host.name}</span>
              {podcast.guestName ? <span>With {podcast.guestName}</span> : null}
              {podcast.hasMedia && (
                <span>
                  {podcast.episodeFormat === "both"
                    ? "Audio and video"
                    : podcast.episodeFormat === "video"
                      ? "Video"
                      : "Audio"}
                </span>
              )}
            </div>
            {podcast.hasMedia ? (
              <PodcastPlaybackGate
                slug={podcast.slug}
                title={podcast.title}
                artwork={podcast.artwork.url}
                artist={podcast.host.name}
                format={podcast.episodeFormat === "video" ? "video" : "audio"}
              />
            ) : (
              <p className="field-help" style={{ marginTop: 28 }}>
                The recording is currently unavailable. You can still read the
                episode notes below.
              </p>
            )}
            {trailerUrl ? (
              <p style={{ marginTop: 16 }}>
                <a
                  className="text-link"
                  href={trailerUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open trailer ↗
                </a>
              </p>
            ) : null}
            {podcast.nextEpisode && (
              <p style={{ marginTop: 24 }}>
                <Link
                  className="text-link"
                  href={"/podcasts/" + podcast.nextEpisode.slug}
                >
                  Next episode · {podcast.nextEpisode.title} →
                </Link>
              </p>
            )}
            <div className="rule" />
            <p className="eyebrow">Episode notes</p>
            <RichText blocks={podcast.showNotes} html={podcast.showNotesHtml} />
            <ShareResource title={podcast.title} label="Share episode" />
            <p style={{ marginTop: 34 }}>
              <Link className="text-link" href="/podcasts">
                All episodes →
              </Link>
            </p>
          </div>
        </div>
      </div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "PodcastEpisode",
          name: podcast.title,
          description: podcast.description,
          datePublished: podcast.publishedAt,
          duration:
            podcast.hasMedia && podcast.durationSeconds > 0
              ? "PT" + podcast.durationSeconds + "S"
              : undefined,
          image: podcast.artwork.url,
          url: podcast.qrDestination,
        }}
      />
    </article>
  );
}
