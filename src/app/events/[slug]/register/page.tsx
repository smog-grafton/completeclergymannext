import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventRegistrationForm } from "@/components/page/EventRegistration";
import { contentRepository } from "@/lib/data";
import { eventSummary } from "@/lib/eventSummary";

export const metadata: Metadata = { title: "Event registration", robots: { index: false } };

export default async function EventRegistrationPage({ params }: { params: Promise<{ slug: string }> }) {
  const event = await contentRepository.getEventBySlug((await params).slug);
  if (!event) notFound();
  const summary = eventSummary(event);
  const full = summary.placesLeft === 0;
  return (
    <section className="page page--muted">
      <div className="content-width" style={{ maxWidth: 620 }}>
        <header className="page-intro page-intro--compact"><h1>{event.title}</h1><p>{[summary.when, summary.where].filter(Boolean).join(". ")}</p></header>
        <div className="surface-panel surface-panel--form">
          {summary.registrationOpen && !full ? <EventRegistrationForm event={summary} /> : <p style={{ margin: 0 }}>{full ? "This event is full." : "Registration is closed for this event."} <Link className="inline-link" href="/events">See other events</Link></p>}
        </div>
      </div>
    </section>
  );
}
