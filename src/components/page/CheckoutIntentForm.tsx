"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { AuthLink } from "@/components/account/AuthDialog";
import { accountJson } from "@/lib/accountApi";
import { PaymentCheckout } from "./PaymentCheckout";
import { formatPrice } from "@/components/books/BookCard";

type Access = {
  canAccess: boolean;
  accessType: string;
  reader?: { available: boolean; modes?: string[] };
};
type Props = {
  bookSlug: string;
  bookTitle: string;
  price: number;
  currency: string;
  hasAudio: boolean;
};
export function CheckoutIntentForm({
  bookSlug,
  bookTitle,
  price,
  currency,
  hasAudio,
}: Props) {
  const { state, user } = useAccountAuth();
  const [access, decide] = useState<Access>();
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const path = `/books/${encodeURIComponent(bookSlug)}`;
  useEffect(() => {
    if (state === "loading") return;
    let current = true;
    decide(undefined);
    fail(false);
    accountJson<{ data: Access }>(path + "/access", {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    })
      .then(({ data }) => {
        if (current) decide(data);
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [state, user?.id, path, attempt]);
  if (error)
    return (
      <div role="alert" className="notice">
        We couldn’t check your library.{" "}
        <button
          type="button"
          className="text-link"
          onClick={() => retry((n) => n + 1)}
        >
          Check again
        </button>
      </div>
    );
  if (!access || state === "loading")
    return <p role="status">Checking your library…</p>;
  const readable = access.reader?.available ?? true;
  const unavailable = !readable && !hasAudio;
  const membership = ["member", "subscription"].includes(access.accessType);
  if (access.canAccess || unavailable || membership || price <= 0) {
    const destination = unavailable
      ? path
      : access.canAccess
        ? path + (readable ? "/read" : "/audio")
        : membership
          ? "/subscriptions"
          : path;
    return (
      <section className="surface-panel">
        <p className="eyebrow">
          {unavailable
            ? "Edition unavailable"
            : access.canAccess
              ? "You have access"
              : membership
                ? "Membership required"
                : "Book details"}
        </p>
        <h2>{bookTitle}</h2>
        <Link className="button" href={destination}>
          {unavailable
            ? "Back to book"
            : access.canAccess
              ? readable
                ? "Open book"
                : "Listen to audiobook"
              : membership
                ? "Explore memberships"
                : "View book"}
        </Link>
      </section>
    );
  }
  if (state === "unauthenticated") {
    const next = "/checkout?book=" + encodeURIComponent(bookSlug);
    return (
      <section className="surface-panel surface-panel--form checkout-order">
        <h2 style={{ marginTop: 0 }}>{bookTitle}</h2>
        <strong>{formatPrice(price, currency)}</strong>
        <p>Sign in or create a free account so the book stays in your library on every device.</p>
        <div className="purchase-links">
          <AuthLink className="button" mode="register" next={next}>Create an account</AuthLink>
          <AuthLink className="button--secondary" next={next}>Sign in</AuthLink>
        </div>
      </section>
    );
  }
  return (
    <section className="surface-panel surface-panel--form">
      <PaymentCheckout amount={price} currency={currency} kind="book" slug={bookSlug} title={bookTitle} />
    </section>
  );
}
