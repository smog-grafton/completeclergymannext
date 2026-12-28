import Link from "next/link";
import Image from "@/components/media/EditorialImage";
import { formatPrice } from "@/components/books/BookCard";
import { dateLabel, durationLabel } from "@/lib/route-utils";
import type { PodcastWithRelations } from "@/types";
import styles from "./podcasts.module.css";

export function podcastAction(podcast: PodcastWithRelations) {
  if (!podcast.hasMedia) return "Read the episode notes";
  return podcast.episodeFormat === "video" ? "Watch now" : podcast.episodeFormat === "both" ? "Listen or watch" : "Listen now";
}

/** What somebody needs to open it. Free episodes say nothing. */
export function podcastAccess(podcast: PodcastWithRelations) {
  const type = podcast.accessType ?? "free";
  if (type.startsWith("purchase") && podcast.price?.amount) return formatPrice(podcast.price.amount, podcast.price.currency);
  return ["member", "subscription", "purchase_or_subscription"].includes(type) ? "Members" : type === "registered" ? "Free account needed" : "";
}

export function PodcastRow({ podcast, heading: Heading = "h2" }: { podcast: PodcastWithRelations; heading?: "h2" | "h3" }) {
  const access = podcastAccess(podcast);
  const compact = Heading === "h3";
  return (
    <article className={styles.row}>
      <div className={styles.thumb}>
        <Image alt="" fill sizes="224px" src={podcast.artwork.url} />
        {podcast.hasMedia && podcast.durationSeconds > 0 ? <span className={styles.length}>{durationLabel(podcast.durationSeconds)}</span> : null}
      </div>
      <div>
        <Heading><Link href={`/podcasts/${podcast.slug}`}>{podcast.title}</Link></Heading>
        {compact ? null : <p className={styles.summary}>{podcast.description}</p>}
        <p className={styles.facts}>
          {podcast.episodeNumber ? <span>Episode {podcast.episodeNumber}</span> : null}
          <span>{dateLabel(podcast.publishedAt)}</span>
          {!compact && podcast.guestName ? <span>With {podcast.guestName}</span> : null}
          {access ? <strong>{access}</strong> : null}
        </p>
      </div>
    </article>
  );
}

/** The big block for one episode. */
export function PodcastLead({ podcast, priority = false }: { podcast: PodcastWithRelations; priority?: boolean }) {
  return (
    <article className={styles.lead}>
      <Link aria-hidden="true" className={styles.leadImage} href={`/podcasts/${podcast.slug}`} tabIndex={-1}>
        <Image alt="" fill priority={priority} sizes="(max-width: 767px) 100vw, 55vw" src={podcast.artwork.url} />
        {podcast.hasMedia && podcast.durationSeconds > 0 ? <span className={styles.length}>{durationLabel(podcast.durationSeconds)}</span> : null}
      </Link>
      <div className={styles.leadBody}>
        <h2>{podcast.title}</h2>
        <p>{podcast.description}</p>
        <Link className={styles.play} href={`/podcasts/${podcast.slug}`}>
          {podcast.hasMedia ? <svg aria-hidden="true" height="16" viewBox="0 0 14 16" width="14"><path d="M0 0v16l14-8z" fill="currentColor" /></svg> : null}
          {podcastAction(podcast)}
        </Link>
      </div>
    </article>
  );
}
