import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/page/PageIntro";
import { PodcastLead, PodcastRow } from "@/components/page/PodcastRow";
import styles from "@/components/page/podcasts.module.css";
import { ResourceFilters } from "@/components/page/ResourceFilters";
import { contentRepository } from "@/lib/data";
import { firstParam, type RouteSearchParams } from "@/lib/route-utils";

export const metadata: Metadata = { title: "Podcast", description: "Conversations that nurture faithful, sustainable Christian ministry.", alternates: { canonical: "/podcasts" } };

export default async function PodcastsPage({ searchParams }: { searchParams: Promise<RouteSearchParams> }) {
  const params = await searchParams;
  const query = firstParam(params.q);
  const topic = firstParam(params.topic);
  const filtered = Boolean(query || topic);
  const all = await contentRepository.getPodcasts({ perPage: 50 });
  const podcasts = filtered ? await contentRepository.getPodcasts({ query, topic, perPage: 40 }) : all;
  const topics = [...new Map(all.data.flatMap((podcast) => podcast.topics.map((item) => [item.slug, item.name] as const))).entries()].map(([value, label]) => ({ value, label }));
  const lead = filtered ? undefined : podcasts.data.find((podcast) => podcast.featured && podcast.hasMedia) ?? podcasts.data[0];
  const rest = podcasts.data.filter((podcast) => podcast.id !== lead?.id);

  return (
    <section className="page">
      <div className="content-width">
        <PageIntro description="Long conversations for people doing the slow, faithful work of pastoral ministry." title="The Complete Clergyman Podcast" />
        {all.data.length > 3 ? <ResourceFilters filters={[{ name: "q", label: "Search episodes", type: "search", placeholder: "Search episodes" }, ...(topics.length ? [{ name: "topic", label: "Topic", options: topics }] : [])]} /> : null}
        {lead ? (
          <PodcastLead podcast={lead} priority />
        ) : null}
        {rest.length ? <ul className={styles.list}>{rest.map((podcast) => <li key={podcast.id}><PodcastRow podcast={podcast} /></li>)}</ul> : null}
        {!podcasts.data.length ? (
          <div className="empty-state">
            <h2>{filtered ? "No episodes match your search" : "The first episode is on its way"}</h2>
            <p>{filtered ? <>Try another word, or <Link className="inline-link" href="/podcasts">see every episode</Link>.</> : "Please come back soon."}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
