"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { AuthLink } from "@/components/account/AuthDialog";
import { formatPrice } from "@/components/books/BookCard";
import { Dialog } from "@/components/ui/Dialog";
import { clearErrorOnInput, Field, fieldErrors } from "@/components/ui/Field";
import { AccountApiError, accountJson } from "@/lib/accountApi";
import styles from "./event.module.css";

export interface EventSummary {
  slug: string;
  title: string;
  when: string;
  where: string;
  registrationOpen: boolean;
  placesLeft?: number | null;
  price?: { amount: number; currency: string };
  ticketed: boolean;
}

type Confirmation = { confirmationCode: string; status: string; attendeeCount: number; amountDue: number | string | null; currency: string; ticketInstructions?: string | null; alreadyRegistered: boolean };

/** The sign-up form. The same one works in the dialog and on its own page. */
export function EventRegistrationForm({ event, onDone }: { event: EventSummary; onDone?: () => void }) {
  const { state, user } = useAccountAuth();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  const [people, setPeople] = useState(1);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const router = useRouter();
  const price = event.ticketed && event.price?.amount ? event.price : undefined;

  async function submit(submitted: FormEvent<HTMLFormElement>) {
    submitted.preventDefault();
    const form = submitted.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const missing: Record<string, string> = {};
    if (!text("name")) missing.name = "Enter your name.";
    if (!text("phone") && !text("email")) missing.phone = "Enter a phone number or an email address.";
    if (people < 1) missing.attendee_count = "Enter at least 1.";
    setErrors(missing);
    setProblem("");
    if (Object.keys(missing).length) return form.querySelector<HTMLInputElement>(`[name="${Object.keys(missing)[0]}"]`)?.focus();
    setPending(true);
    try {
      const body = await accountJson<{ data: Confirmation }>(`/events/${encodeURIComponent(event.slug)}/registrations`, {
        method: "POST",
        body: JSON.stringify({ name: text("name"), phone: text("phone") || null, email: text("email") || null, attendee_count: people }),
      });
      setConfirmation(body.data);
      router.refresh();
    } catch (reason) {
      const fields = reason instanceof AccountApiError ? fieldErrors(reason.fields) : {};
      setErrors(fields);
      if (!["name", "phone", "email", "attendee_count"].some((name) => fields[name])) setProblem(reason instanceof Error ? reason.message : "We could not save your place. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (confirmation) {
    const due = Number(confirmation.amountDue ?? 0);
    return (
      <div role="status">
        <h3 className={styles.thanks}>{confirmation.alreadyRegistered ? "You already have a place" : due > 0 ? "Your place is reserved" : "You are registered"}</h3>
        <div className={styles.ticket}>
          <p>Your code</p>
          <strong>{confirmation.confirmationCode}</strong>
          <p>{confirmation.attendeeCount === 1 ? "1 person" : `${confirmation.attendeeCount} people`}, {event.when}</p>
        </div>
        <p>Take a screenshot of this code and show it when you arrive.{state === "authenticated" ? " It is also saved in your account." : ""}</p>
        {due > 0 ? <p className="notice"><strong>{formatPrice(due, confirmation.currency)} to pay.</strong> {confirmation.ticketInstructions || "The events team will contact you with the payment steps."}</p> : null}
        <div className={styles.actions}>
          {onDone ? <button className="button" onClick={onDone} type="button">Done</button> : <Link className="button" href={`/events/${event.slug}`}>Back to the event</Link>}
          {state === "authenticated" ? <Link className="button--secondary" href="/account">Open my account</Link> : null}
        </div>
      </div>
    );
  }

  return (
    // Remounting once the account loads fills in the details somebody already gave us.
    <form className="auth-form" key={user?.id ?? "guest"} noValidate onInput={clearErrorOnInput(setErrors)} onSubmit={submit}>
      {state === "unauthenticated" ? <p>Have an account? <AuthLink className="inline-link" next={`/events/${event.slug}/register`} reason="Sign in and we will fill in your details.">Sign in</AuthLink> to keep this in your account. You can also register without one.</p> : null}
      <Field autoComplete="name" defaultValue={user?.name} error={errors.name} label="Full name" name="name" />
      <Field autoComplete="tel" defaultValue={user?.phone ?? ""} error={errors.phone} inputMode="tel" label="Phone number" name="phone" placeholder="0772 123456" type="tel" />
      <Field autoComplete="email" defaultValue={user?.email ?? ""} error={errors.email} help="Optional if you gave a phone number." label="Email address" name="email" type="email" />
      <Field error={errors.attendee_count} inputMode="numeric" label="How many people are coming?" max={event.placesLeft ?? undefined} min={1} name="attendee_count" onChange={(input) => setPeople(Number(input.target.value))} type="number" value={people || ""} />
      {price ? <p className={styles.total}><span>{people || 0} × {formatPrice(price.amount, price.currency)}</span><strong>{formatPrice(price.amount * people, price.currency)}</strong></p> : null}
      {problem ? <p className="field-error" role="alert">{problem}</p> : null}
      <button aria-busy={pending} className="button" disabled={pending} type="submit">{pending ? "Saving your place…" : price ? "Reserve my place" : "Register"}</button>
      {price ? <p className="field-help">You do not pay now. You will get the payment steps next.</p> : null}
    </form>
  );
}

export function EventRegistration({ event }: { event: EventSummary }) {
  const [open, setOpen] = useState(false);
  if (!event.registrationOpen) return <p className="notice">Registration is closed for this event.</p>;
  if (event.placesLeft === 0) return <p className="notice">This event is full.</p>;
  return (
    <>
      <button className="button" onClick={() => setOpen(true)} type="button">{event.ticketed ? "Reserve a place" : "Register for this event"}</button>
      <Dialog description={[event.when, event.where].filter(Boolean).join(". ")} onClose={() => setOpen(false)} open={open} title={event.title}>
        <EventRegistrationForm event={event} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}
