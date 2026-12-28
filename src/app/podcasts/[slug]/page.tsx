import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "@/components/media/EditorialImage";
import { JsonLd } from "@/components/page/JsonLd";
import { PodcastPlaybackGate } from "@/components/page/PodcastPlaybackGate";
import { PodcastRow } from "@/components/page/PodcastRow";
import styles from "@/components/page/podcasts.module.css";
import { RichText } from "@/components/page/RichText";
import { ShareResource } from "@/components/page/ShareResource";
import { contentRepository } from "@/lib/data";
import { plainTextFromHtml } from "@/lib/editorialContent";
import { dateLabel, durationLabel } from "@/lib/route-utils";
import { contentMetadata } from "@/lib/siteMetadata";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return contentMetadata("podcasts", (await params).slug, "Podcast");
}

export default async function PodcastDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const [podcast, others] = await Promise.all([
    contentRepository.getPodcastBySlug(slug),
    contentRepository.getPodcasts({ perPage: 6 }).then(({ data }) => data.filter((item) => item.slug !== slug).slice(0, 5)).catch(() => []),
  ]);
  if (!podcast) notFound();
  const video = podcast.episodeFormat === "video";
  const next = podcast.nextEpisode && others.find((item) => item.slug === podcast.nextEpisode?.slug);
  const more = next ? [next, ...others.filter((item) => item !== next)] : others;
  const notes = plainTextFromHtml(podcast.showNotesHtml ?? "");
  // The summary is often the opening line of the notes. Show it only once.
  const summary = notes.slice(0, 60) === podcast.description.slice(0, 60) ? "" : podcast.description;
  const player = <PodcastPlaybackGate artist={podcast.host.name} artwork={podcast.artwork.url} format={video ? "video" : "audio"} slug={podcast.slug} title={podcast.title} />;

  return (
    <article className="page">
      <div className="content-width">
        <header className={styles.head}>
          <Link className="text-link" href="/podcasts">All episodes</Link>
          <h1>{podcast.title}</h1>
          <p className={styles.facts}>
            {podcast.episodeNumber ? <span>Episode {podcast.episodeNumber}</span> : null}
            <span>{dateLabel(podcast.publishedAt)}</span>
            {podcast.hasMedia && podcast.durationSeconds > 0 ? <span>{durationLabel(podcast.durationSeconds)}</span> : null}
            {podcast.host.name ? <span>Hosted by {podcast.host.name}</span> : null}
            {podcast.guestName ? <span>With {podcast.guestName}{podcast.guestRole ? `, ${podcast.guestRole}` : ""}</span> : null}
          </p>
        </header>
        {!podcast.hasMedia ? <p className="notice">The recording is not available at the moment. You can still read the notes below.</p>
          : video ? player
          : <div className={styles.audio}><Image alt={podcast.artwork.alt} height={podcast.artwork.height} sizes="(max-width: 767px) 144px, 272px" src={podcast.artwork.url} width={podcast.artwork.width} /><div>{player}</div></div>}
        <div className={styles.columns}>
          <div>
            <h2>About this episode</h2>
            {summary ? <p className="page-lede" style={{ margin: "0 0 1.5rem" }}>{summary}</p> : null}
            <RichText blocks={podcast.showNotes} html={podcast.showNotesHtml} />
            <div className={styles.actions}>
              <ShareResource label="Share this episode" title={podcast.title} />
              {podcast.trailerUrl ? <a className="text-link" href={podcast.trailerUrl} rel="noreferrer" target="_blank">Watch the trailer</a> : null}
            </div>
          </div>
          {more.length ? (
            <section className={styles.more}>
              <h2>More episodes</h2>
              <ul className={styles.list}>{more.map((item) => <li key={item.id}><PodcastRow heading="h3" podcast={item} /></li>)}</ul>
            </section>
          ) : null}
        </div>
      </div>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "PodcastEpisode", name: podcast.title, description: podcast.description, datePublished: podcast.publishedAt, duration: podcast.hasMedia && podcast.durationSeconds > 0 ? `PT${podcast.durationSeconds}S` : undefined, image: podcast.artwork.url, url: podcast.qrDestination }} />
    </article>
  );
}
