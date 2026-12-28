import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "@/components/media/EditorialImage";
import { formatPrice } from "@/components/books/BookCard";
import { EventRegistration } from "@/components/page/EventRegistration";
import styles from "@/components/page/event.module.css";
import { JsonLd } from "@/components/page/JsonLd";
import { RichText } from "@/components/page/RichText";
import { contentRepository } from "@/lib/data";
import { eventPlace, eventSummary } from "@/lib/eventSummary";
import { eventWhen } from "@/lib/route-utils";
import { contentMetadata } from "@/lib/siteMetadata";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return contentMetadata("events", (await params).slug, "Event");
}

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const event = await contentRepository.getEventBySlug((await params).slug);
  if (!event) notFound();
  const when = eventWhen(event.startsAt, event.endsAt);
  const { name, email, phone } = event.contact;
  // The address often names the town already.
  const town = [event.city, event.country].filter((part) => part && !event.address.includes(part)).join(", ");

  return (
    <article className="page">
      <div className="content-width">
        <div className="two-column-detail">
          <aside className="sticky-column">
            <Image alt={event.image.alt} height={event.image.height} sizes="(max-width: 767px) 100vw, 34vw" src={event.image.url} style={{ width: "100%", height: "auto", display: "block" }} width={event.image.width} />
          </aside>
          <div>
            <h1 className="detail-title">{event.title}</h1>
            <p className="detail-subtitle">{event.shortDescription}</p>
            <dl className={styles.facts}>
              <div><dt>When</dt><dd><strong>{when.date}</strong>{when.time}</dd></div>
              {eventPlace(event) ? <div><dt>Where</dt><dd><strong>{event.venue || (event.city || event.country ? [event.city, event.country].filter(Boolean).join(", ") : "Online")}</strong>{[event.address, event.venue ? town : ""].filter(Boolean).join(", ")}</dd></div> : null}
              {event.organiser ? <div><dt>Organiser</dt><dd>{event.organiser}</dd></div> : null}
              {event.ticketSalesEnabled && event.price?.amount ? <div><dt>Ticket</dt><dd>{formatPrice(event.price.amount, event.price.currency)} each</dd></div> : null}
              {event.registrationOpen && event.placesLeft ? <div><dt>Places</dt><dd>{event.placesLeft} left</dd></div> : null}
            </dl>
            <EventRegistration event={eventSummary(event)} />
            <div className="rule" />
            <RichText blocks={event.description} html={event.descriptionHtml} />
            {email || phone ? (
              <section className={styles.contact}>
                <h2>Questions about this event?</h2>
                <p>
                  Contact {name || "the events team"}
                  {email ? <> at <a className="inline-link" href={`mailto:${email}`}>{email}</a></> : null}
                  {phone ? <>{email ? " or" : ""} on <a className="inline-link" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a></> : null}.
                </p>
              </section>
            ) : null}
          </div>
        </div>
      </div>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Event", name: event.title, description: event.shortDescription, startDate: event.startsAt, endDate: event.endsAt, image: event.image.url, location: { "@type": "Place", name: event.venue, address: event.address }, organizer: { "@type": "Organization", name: event.organiser } }} />
    </article>
  );
}
