"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AccountApiError, accountJson } from "@/lib/accountApi";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { useAuthDialog } from "@/components/account/AuthDialog";
import { Field } from "@/components/ui/Field";
import { PaymentMarks } from "./PaymentMarks";
import styles from "./payment.module.css";

type Method = "mobile_money" | "card";
type Gateway = { code: "iotec" | "flutterwave"; name: string; methods: Method[] };
type Choice = { id: string; gateway: Gateway["code"]; method: Method; label: string; hint: string };
type Inline = {
  public_key: string;
  tx_ref: string;
  amount: number;
  currency: string;
  payment_options: string;
  customer: { email: string; name: string; phonenumber?: string | null };
  customizations: { title: string; description: string };
};
type Payment = {
  reference: string;
  status: "pending" | "paid" | "failed" | "cancelled" | "expired";
  provider: Gateway["code"];
  message?: string | null;
  statusToken: string;
  inline?: Inline | null;
  reused?: boolean;
};

declare global {
  interface Window {
    FlutterwaveCheckout?: (config: Inline & { callback: (response: { transaction_id?: string }) => void; onclose: () => void }) => { close?: () => void } | void;
  }
}

export interface PaymentCheckoutProps {
  kind: "book" | "podcast" | "subscription" | "donation";
  slug?: string;
  title: string;
  amount: number;
  currency: string;
  donation?: { name?: string; email: string; phone?: string; frequency: "one_time" | "monthly"; isAnonymous?: boolean };
  /** The purchase is confirmed. Refresh whatever it unlocked. */
  onPaid?: () => void;
  /** Closes the surrounding dialog from the confirmation. */
  onFinished?: () => void;
  /** The provider's own window is opening or has closed. */
  onProviderWindow?: (open: boolean) => void;
}

const providerScript = "https://checkout.flutterwave.com/v3.js";

function loadFlutterwave(): Promise<void> {
  if (window.FlutterwaveCheckout) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = providerScript;
    script.async = true;
    script.onload = () => (window.FlutterwaveCheckout ? resolve() : reject());
    script.onerror = () => { script.remove(); reject(); };
    document.head.appendChild(script);
  });
}

function toChoices(gateways: Gateway[]): Choice[] {
  const choices = gateways.flatMap((gateway) => gateway.methods.map((method): Choice => ({
    id: `${gateway.code}:${method}`,
    gateway: gateway.code,
    method,
    label: method === "card" ? "Pay by card" : gateway.code === "iotec" ? "Pay via Mobile Money" : "Mobile Money with Flutterwave",
    hint: method === "card" ? "Visa or Mastercard, through Flutterwave" : gateway.code === "iotec" ? "MTN or Airtel. You approve it on your phone" : "MTN or Airtel, in a separate window",
  })));
  // The phone prompt needs the fewest steps, so it comes first.
  return choices.sort((a, b) => Number(b.gateway === "iotec") - Number(a.gateway === "iotec"));
}

export function PaymentCheckout({ kind, slug, title, amount, currency, donation, onPaid, onFinished, onProviderWindow }: PaymentCheckoutProps) {
  const [choices, setChoices] = useState<Choice[]>();
  const [chosen, setChosen] = useState("");
  const [typedPhone, setTypedPhone] = useState<string>();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [waitedLong, setWaitedLong] = useState(false);
  const requestKey = useRef<string | null>(null);
  const settled = useRef(false);
  const paidCallback = useRef(onPaid);
  paidCallback.current = onPaid;
  const router = useRouter();
  const { state: authState, user } = useAccountAuth();
  const openAuth = useAuthDialog();
  const choice = choices?.find((option) => option.id === chosen) ?? choices?.[0];
  const phone = typedPhone ?? donation?.phone ?? user?.phone ?? "";
  const price = new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: currency === "UGX" ? 0 : 2 }).format(amount);

  const loadChoices = useCallback(async () => {
    setError("");
    setChoices(undefined);
    try {
      const { data } = await accountJson<{ data: { gateways?: Gateway[] } }>(`/payments/methods?currency=${encodeURIComponent(currency)}`);
      setChoices(toChoices(data.gateways ?? []));
    } catch {
      setChoices([]);
      setError("We could not load the ways to pay. Check your connection and try again.");
    }
  }, [currency]);

  useEffect(() => { void loadChoices(); }, [loadChoices]);

  const accept = useCallback((next: Payment) => {
    setPayment((current) => ({ ...current, ...next, inline: next.inline ?? current?.inline }));
    if (next.status !== "pending") requestKey.current = null;
    if (next.status === "paid" && !settled.current) {
      settled.current = true;
      router.refresh();
      paidCallback.current?.();
    }
  }, [router]);

  const check = useCallback(async (current: Payment) => {
    try {
      const { data } = await accountJson<{ data: Payment }>(`/payments/${encodeURIComponent(current.reference)}/status?token=${encodeURIComponent(current.statusToken)}`);
      setOffline(false);
      accept(data);
    } catch {
      // Losing the connection says nothing about the payment. Keep checking.
      setOffline(true);
    }
  }, [accept]);

  const pending = payment?.status === "pending" ? payment : null;
  const pendingReference = pending?.reference;
  const latest = useRef(pending);
  latest.current = pending;
  useEffect(() => {
    if (!pendingReference) return;
    const recheck = () => { if (latest.current) void check(latest.current); };
    const timer = window.setInterval(recheck, 5000);
    const patience = window.setTimeout(() => setWaitedLong(true), 60_000);
    window.addEventListener("online", recheck);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(patience);
      window.removeEventListener("online", recheck);
    };
  }, [check, pendingReference]);

  async function openProviderWindow(current: Payment) {
    if (!current.inline) return;
    setError("");
    try {
      await loadFlutterwave();
    } catch {
      setError("The payment window could not open. Check your connection, then use the button to try again. You have not been charged.");
      return;
    }
    onProviderWindow?.(true);
    const provider = window.FlutterwaveCheckout?.({
      ...current.inline,
      callback: ({ transaction_id }) => {
        if (provider) provider.close?.();
        onProviderWindow?.(false);
        accountJson<{ data: Payment }>(`/payments/${encodeURIComponent(current.reference)}/verify`, { method: "POST", body: JSON.stringify({ transaction_id: transaction_id ? String(transaction_id) : null, token: current.statusToken }) })
          .then(({ data }) => accept(data))
          // The regular check above still settles it.
          .catch(() => undefined);
      },
      onclose: () => onProviderWindow?.(false),
    });
  }

  async function pay() {
    if (!choice) return;
    if (choice.gateway === "iotec" && !phone.trim()) return setError("Enter the phone number that will approve this payment.");
    setError("");
    setWaitedLong(false);
    setStarting(true);
    settled.current = false;
    requestKey.current ??= crypto.randomUUID().replaceAll("-", "");
    try {
      const { data } = await accountJson<{ data: Payment }>(kind === "donation" ? "/donations/checkout" : "/payments/checkout", {
        method: "POST",
        headers: { "Idempotency-Key": requestKey.current },
        body: JSON.stringify({
          kind, gateway: choice.gateway, method: choice.method, phone: phone.trim() || null,
          ...(kind === "donation"
            ? { amount, currency, name: donation?.name || null, email: donation?.email, frequency: donation?.frequency, is_anonymous: donation?.isAnonymous ?? false }
            : { slug }),
        }),
      });
      setPayment(null);
      accept(data);
      if (data.status === "pending" && data.inline) await openProviderWindow(data);
    } catch (reason) {
      // Keep the key when the outcome is unknown, so a retry cannot charge twice.
      if (reason instanceof AccountApiError && reason.status && reason.status < 500) requestKey.current = null;
      setError(reason instanceof AccountApiError && reason.status === 429 ? "Too many tries. Wait a minute, then try again." : reason instanceof Error ? reason.message : "We could not start your payment.");
    } finally {
      setStarting(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind !== "donation" && authState !== "authenticated") openAuth({ reason: "Sign in so your purchase is saved to your account." });
    else void pay();
  }

  if (payment?.status === "paid")
    return (
      <div className={styles.outcome} role="status">
        <svg aria-hidden="true" height="56" viewBox="0 0 56 56" width="56"><circle cx="28" cy="28" fill="#2f6f45" r="28" /><path d="m16 29 8 8 16-18" fill="none" stroke="#fff" strokeWidth="4.5" /></svg>
        <h3>{kind === "donation" ? "Thank you for your gift" : "Payment received"}</h3>
        <p>{kind === "donation" ? `Your ${price} supports the work of The Complete Clergyman.` : kind === "subscription" ? "Your membership is active." : `${title} is now yours.`}</p>
        <div className={styles.actions}>
          {kind === "book" ? <Link className="button" href={`/books/${slug}/read`}>Open the book</Link> : null}
          {kind === "subscription" ? <Link className="button" href="/account/library">Open my library</Link> : null}
          {onFinished ? <button className={kind === "book" || kind === "subscription" ? "button--secondary" : "button"} onClick={onFinished} type="button">{kind === "podcast" ? "Play the episode" : "Close"}</button> : null}
        </div>
      </div>
    );

  if (pending) {
    const byPhone = pending.provider === "iotec";
    return (
      <div aria-live="polite">
        <div className={styles.waiting}>
          <span aria-hidden="true" className={styles.pulse} />
          <h3>{byPhone ? "Check your phone" : pending.inline ? "Finish paying in the payment window" : "Checking your payment"}</h3>
        </div>
        {byPhone ? (
          <ol className={styles.steps}>
            <li>Open the Mobile Money message{phone ? ` on ${phone}` : ""}.</li>
            <li>Enter your PIN to approve {price}.</li>
            <li>Come back here. This page updates by itself.</li>
          </ol>
        ) : <p>{pending.inline ? `${pending.reused ? "You started this payment earlier and did not finish it. " : ""}The window takes cards and Mobile Money. If you closed it by mistake, open it again. You will only be charged once.` : pending.message}</p>}
        {pending.reused && byPhone ? <p className="notice">You already started this payment, so we did not send a second one. Approve the first message, or wait for it to end and try again.</p> : null}
        {error ? <p className="field-error" role="alert">{error}</p> : null}
        {offline ? <p className="field-help">Your connection dropped. We will check again as soon as it is back. You will not be charged twice.</p> : null}
        <div className={styles.actions}>
          {pending.inline ? <button className="button" onClick={() => void openProviderWindow(pending)} type="button">Open the payment window</button> : null}
          <button className="button--secondary" onClick={() => void check(pending)} type="button">I have paid, check now</button>
        </div>
        {waitedLong ? <p className="field-help">This is taking longer than usual. You can close this and carry on. Your {kind === "donation" ? "gift is recorded" : "purchase appears in your account"} as soon as the payment is confirmed.</p> : null}
      </div>
    );
  }

  return (
    <form aria-busy={starting} className={styles.form} noValidate onSubmit={submit}>
      <p className={styles.total}><span>{title}</span><strong>{price}</strong></p>
      {payment ? <p className="notice" role="alert"><strong>The payment did not go through.</strong> {payment.message ?? "You have not been charged."} You can try again.</p> : null}
      {!choices ? <p role="status">Loading ways to pay…</p> : choices.length ? (
        <fieldset className={styles.choices}>
          <legend className="field-label">How would you like to pay?</legend>
          {choices.map((option) => (
            <label key={option.id}>
              <input checked={choice?.id === option.id} name="payment-choice" onChange={() => setChosen(option.id)} type="radio" />
              <span><strong>{option.label}</strong><small>{option.hint}</small></span>
              <PaymentMarks method={option.method} />
            </label>
          ))}
        </fieldset>
      ) : error ? null : <p className="notice">We cannot take payments in {currency} at the moment. Please try again later.</p>}
      {choice?.gateway === "iotec" ? <Field autoComplete="tel" inputMode="tel" label="Mobile Money number" name="phone" onChange={(event) => { setTypedPhone(event.target.value); setError(""); }} placeholder="0772 123456" type="tel" value={phone} /> : null}
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {choices?.length ? <button className="button" disabled={starting} type="submit">{starting ? "Starting…" : `Pay ${price}`}</button> : error ? <button className="button--secondary" onClick={() => void loadChoices()} type="button">Try again</button> : null}
      <p className="field-help">Your payment provider handles your PIN and card details. We never see them.</p>
    </form>
  );
}

