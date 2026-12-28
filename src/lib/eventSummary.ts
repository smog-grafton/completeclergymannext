import type { EventSummary } from "@/components/page/EventRegistration";
import { eventWhen } from "@/lib/route-utils";
import type { EventWithRelations } from "@/types";

export const eventPlace = (event: EventWithRelations) => [event.venue, event.city, event.country].filter(Boolean).join(", ") || (event.meetingUrl ? "Online" : "");

export function eventSummary(event: EventWithRelations): EventSummary {
  const when = eventWhen(event.startsAt, event.endsAt);
  return {
    slug: event.slug,
    title: event.title,
    when: [when.date, when.time.toLowerCase()].filter(Boolean).join(", "),
    where: eventPlace(event),
    registrationOpen: Boolean(event.registrationOpen),
    placesLeft: event.placesLeft,
    price: event.price,
    ticketed: Boolean(event.ticketSalesEnabled),
  };
}
