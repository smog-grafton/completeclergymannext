"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AccountApiError, accountJson, apiOrigin } from "@/lib/accountApi";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";

type Gateway = {
  code: "iotec" | "flutterwave";
  name: string;
  methods: ("mobile_money" | "card")[];
  publicKey?: string | null;
};
type Inline = {
  public_key: string;
  tx_ref: string;
  amount: number;
  currency: string;
  payment_options: string;
  customer: { email: string; name: string; phonenumber?: string | null };
  customizations: { title: string; description: string };
};
type PaymentPayload = {
  reference: string;
  status: "pending" | "paid" | "failed" | "cancelled" | "expired";
  provider: "iotec" | "flutterwave";
  method: string;
  amount: string | number;
  currency: string;
  message?: string | null;
  statusToken: string;
  inline?: Inline | null;
  reused?: boolean;
  attempts?: number;
  lastCheckedAt?: string | null;
  nextCheckAt?: string | null;
  canRetry?: boolean;
};

declare global {
  interface Window {
    FlutterwaveCheckout?: (
      config: Inline & {
        callback: (response: { transaction_id?: string }) => void;
        onclose: () => void;
      },
    ) => void;
  }
}

interface PaymentCheckoutProps {
  kind: "book" | "podcast" | "subscription" | "donation";
  slug?: string;
  title: string;
  amount: number;
  currency: string;
  donation?: {
    name?: string;
    email: string;
    phone?: string;
    frequency: "one_time" | "monthly";
    isAnonymous?: boolean;
  };
  onPaid?: () => void;
}

export function PaymentCheckout({
  kind,
  slug,
  title,
  amount,
  currency,
  donation,
  onPaid,
}: PaymentCheckoutProps) {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [gateway, setGateway] = useState<Gateway | null>(null);
  const [method, setMethod] = useState<"mobile_money" | "card">("mobile_money");
  const [phone, setPhone] = useState(donation?.phone ?? "");
  const [payment, setPayment] = useState<PaymentPayload | null>(null);
  const [state, setState] = useState<
    "loading" | "ready" | "starting" | "awaiting" | "paid" | "failed"
  >("loading");
  const [error, setError] = useState("");
  const [connectionMessage, setConnectionMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const scriptRequested = useRef(false);
  const idempotencyKey = useRef<string | null>(null);
  const router = useRouter();
  const { state: authState } = useAccountAuth();

  useEffect(() => {
    fetch(
      `${apiOrigin()}/api/v1/payments/methods?currency=${encodeURIComponent(currency)}`,
      { headers: { Accept: "application/json" } },
    )
      .then(async (response) =>
        response.ok
          ? (response.json() as Promise<{ data: { gateways: Gateway[] } }>)
          : Promise.reject(
              new Error("Secure payment methods are not available right now."),
            ),
      )
      .then(({ data }) => {
        const choices = data.gateways ?? [];
        if (!choices.length)
          throw new Error(
            "No payment method is available for this currency right now.",
          );
        setGateways(choices);
        const first =
          choices.find((item) => item.methods.includes("mobile_money")) ??
          choices[0] ??
          null;
        setGateway(first);
        setMethod(
          first?.methods.includes("mobile_money") ? "mobile_money" : "card",
        );
        setState("ready");
      })
      .catch((reason: Error) => {
        setError(reason.message);
        setState("failed");
      });
  }, [currency]);

  useEffect(() => {
    const offline = () =>
      setConnectionMessage(
        "Your connection was interrupted. This payment has not been repeated; we will check its existing reference again when you reconnect.",
      );
    const online = () => {
      setConnectionMessage("");
      if (payment) void refreshPayment(payment);
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [payment]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (
      !payment ||
      !["awaiting", "starting"].includes(state) ||
      payment.status !== "pending"
    )
      return;
    const interval = window.setInterval(() => {
      void refreshPayment(payment);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [payment?.reference, state]); // eslint-disable-line react-hooks/exhaustive-deps

  async function refreshPayment(current: PaymentPayload) {
    setChecking(true);
    try {
      const result = await accountJson<{ data: PaymentPayload }>(
        `/payments/${encodeURIComponent(current.reference)}/status?token=${encodeURIComponent(current.statusToken)}`,
      );
      setPayment((old) => (old ? { ...old, ...result.data } : result.data));
      setConnectionMessage("");
      if (result.data.status === "paid") {
        idempotencyKey.current = null;
        setState("paid");
        router.refresh();
        onPaid?.();
      }
      if (["failed", "cancelled", "expired"].includes(result.data.status)) {
        idempotencyKey.current = null;
        setState("failed");
      }
    } catch {
      // A lost connection does not mean the provider rejected payment. Preserve
      // the reference and keep browser/server reconciliation running.
      setConnectionMessage(
        "We could not check the provider just now. Your payment request is still protected from being sent twice, and we will retry automatically.",
      );
    } finally {
      setChecking(false);
    }
  }

  function checkoutKey(): string {
    if (!idempotencyKey.current)
      idempotencyKey.current =
        typeof globalThis.crypto?.randomUUID === "function"
          ? globalThis.crypto.randomUUID().replace(/-/g, "")
          : `payment_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    return idempotencyKey.current;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind !== "donation" && authState !== "authenticated") {
      const next =
        kind === "subscription"
          ? "/subscriptions"
          : kind === "podcast"
            ? `/podcasts/${slug ?? ""}`
            : `/checkout?book=${slug ?? ""}`;
      router.push(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    if (!gateway) return;
    if (gateway.code === "iotec" && !phone.trim()) {
      setError("Enter the mobile number that will approve this payment.");
      return;
    }
    setError("");
    setState("starting");
    try {
      const body =
        kind === "donation"
          ? {
              kind,
              amount,
              currency,
              name: donation?.name || null,
              email: donation?.email,
              phone,
              frequency: donation?.frequency,
              is_anonymous: donation?.isAnonymous ?? false,
              gateway: gateway.code,
              method,
            }
          : { kind, slug, gateway: gateway.code, method, phone };
      const path =
        kind === "donation" ? "/donations/checkout" : "/payments/checkout";
      const response = await accountJson<{ data: PaymentPayload }>(path, {
        method: "POST",
        headers: { "Idempotency-Key": checkoutKey() },
        body: JSON.stringify(body),
      });
      setPayment(response.data);
      if (response.data.status === "paid") {
        idempotencyKey.current = null;
        setState("paid");
        router.refresh();
        onPaid?.();
        return;
      }
      if (response.data.status !== "pending") {
        idempotencyKey.current = null;
        setState("failed");
        return;
      }
      if (
        response.data.provider === "flutterwave" &&
        response.data.inline &&
        !response.data.reused
      )
        await openFlutterwave(response.data);
      else setState("awaiting");
    } catch (reason) {
      if (
        reason instanceof AccountApiError &&
        reason.status &&
        reason.status < 500
      )
        idempotencyKey.current = null;
      setError(
        reason instanceof Error
          ? reason.message
          : "We could not start your secure payment.",
      );
      setState("ready");
    }
  }

  async function openFlutterwave(created: PaymentPayload) {
    const launch = () => {
      if (!window.FlutterwaveCheckout || !created.inline) {
        setError("Flutterwave checkout could not be loaded. Please try again.");
        setState("ready");
        return;
      }
      setState("awaiting");
      window.FlutterwaveCheckout({
        ...created.inline,
        callback: async ({ transaction_id }) => {
          try {
            const result = await accountJson<{ data: PaymentPayload }>(
              `/payments/${encodeURIComponent(created.reference)}/verify`,
              {
                method: "POST",
                body: JSON.stringify({
                  transaction_id,
                  token: created.statusToken,
                }),
              },
            );
            setPayment(result.data);
            setState(
              result.data.status === "paid"
                ? "paid"
                : result.data.status === "pending"
                  ? "awaiting"
                  : "failed",
            );
            if (result.data.status === "paid") {
              idempotencyKey.current = null;
              router.refresh();
              onPaid?.();
            }
          } catch (reason) {
            setError(
              reason instanceof Error
                ? reason.message
                : "We could not verify this payment yet.",
            );
            setState("awaiting");
          }
        },
        onclose: () =>
          setState((current) =>
            current === "starting" ? "awaiting" : current,
          ),
      });
    };
    if (window.FlutterwaveCheckout) {
      launch();
      return;
    }
    if (scriptRequested.current) return;
    scriptRequested.current = true;
    const script = document.createElement("script");
    script.src = "https://checkout.flutterwave.com/v3.js";
    script.async = true;
    script.onload = launch;
    script.onerror = () => {
      scriptRequested.current = false;
      setError("Flutterwave checkout could not be loaded. Please try again.");
      setState("ready");
    };
    document.head.appendChild(script);
  }

  const amountLabel = new Intl.NumberFormat("en-UG", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "UGX" ? 0 : 2,
  }).format(amount);
  if (state === "paid")
    return (
      <div className="notice notice--success" role="status">
        <h2 style={{ marginTop: 0 }}>Payment confirmed</h2>
        <p>
          {kind === "donation"
            ? "Thank you for supporting The Complete Clergyman."
            : title + " is now available to you."}
        </p>
        {kind === "book" && (
          <div className="purchase-links">
            <Link href={"/books/" + slug} className="button">
              Open book
            </Link>
            <Link href="/account/library" className="text-link">
              My library →
            </Link>
          </div>
        )}
        {kind === "podcast" && (
          <button
            type="button"
            className="button"
            onClick={() => window.location.reload()}
          >
            Open episode
          </button>
        )}
        {kind === "subscription" && (
          <Link className="button" href="/account/library">
            Open my library
          </Link>
        )}
      </div>
    );
  if (state === "failed" && !gateways.length)
    return (
      <div className="notice" role="alert">
        <h2 style={{ marginTop: 0 }}>Payment unavailable</h2>
        <p>
          {error || "No secure payment method is available for this currency."}
        </p>
      </div>
    );

  return (
    <form
      className="surface-panel"
      onSubmit={submit}
      aria-busy={state === "loading" || state === "starting" || checking}
    >
      <p className="eyebrow">Secure checkout</p>
      <h2
        style={{
          marginTop: 0,
          fontFamily: "var(--heading-font)",
          fontSize: "2rem",
          fontWeight: 500,
        }}
      >
        {title}
      </h2>
      <p style={{ color: "var(--muted)" }}>{amountLabel}</p>
      {state === "awaiting" && payment ? (
        <div className="notice" role="status" aria-live="polite">
          <strong>
            {payment.provider === "iotec"
              ? "Approve the prompt on your phone."
              : "Payment submitted — verifying securely."}
          </strong>
          <p>
            {payment.message ||
              "We are checking the provider directly. Do not close this page until confirmation appears."}
          </p>
          <p className="field-help" style={{ marginBottom: 0 }}>
            {checking
              ? "Checking the provider now…"
              : connectionMessage ||
                (payment.reused
                  ? "Your existing payment request is still active. A second charge has not been created."
                  : "We continue checking this exact payment reference automatically.")}
          </p>
          {payment.lastCheckedAt ? (
            <p className="field-help" style={{ marginBottom: 0 }}>
              Last checked{" "}
              {new Date(payment.lastCheckedAt).toLocaleTimeString()}{" "}
              {payment.nextCheckAt
                ? "· the server will check again automatically"
                : ""}
            </p>
          ) : null}
          <button
            className="button--secondary"
            type="button"
            onClick={() => void refreshPayment(payment)}
            disabled={checking}
            style={{ marginTop: 16 }}
          >
            {checking ? "Checking…" : "Check status now"}
          </button>
        </div>
      ) : (
        <>
          <fieldset
            className="form-field"
            style={{ border: 0, margin: "22px 0 0", padding: 0 }}
          >
            <legend className="field-label">Payment method</legend>
            {gateways.map((option) => (
              <label
                key={option.code}
                style={{ display: "block", marginBottom: 10 }}
              >
                <input
                  type="radio"
                  checked={gateway?.code === option.code}
                  onChange={() => {
                    setGateway(option);
                    setMethod(
                      option.methods.includes("mobile_money")
                        ? "mobile_money"
                        : "card",
                    );
                  }}
                />{" "}
                {option.name}
              </label>
            ))}
          </fieldset>
          {gateway?.methods.length && gateway.methods.length > 1 ? (
            <fieldset
              className="form-field"
              style={{ border: 0, margin: "16px 0 0", padding: 0 }}
            >
              <legend className="field-label">Pay with</legend>
              {gateway.methods.map((option) => (
                <label key={option} style={{ marginRight: 18 }}>
                  <input
                    type="radio"
                    checked={method === option}
                    onChange={() => setMethod(option)}
                  />{" "}
                  {option === "mobile_money" ? "Mobile Money" : "Card"}
                </label>
              ))}
            </fieldset>
          ) : null}
          {gateway?.code === "iotec" ? (
            <div className="form-field" style={{ marginTop: 16 }}>
              <label className="field-label" htmlFor="payment-phone">
                Mobile Money number
              </label>
              <input
                className="field"
                id="payment-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="07XXXXXXXX or 2567XXXXXXXX"
                autoComplete="tel"
                required
              />
            </div>
          ) : null}
        </>
      )}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      {state === "failed" && payment?.message ? (
        <p className="field-help" role="status">
          {payment.message} You may begin a new payment request.
        </p>
      ) : null}
      {state !== "awaiting" ? (
        <button
          className="button"
          type="submit"
          disabled={state === "loading" || state === "starting" || !gateway}
          style={{ marginTop: 24 }}
        >
          {state === "starting"
            ? "Starting secure checkout…"
            : `Pay ${amountLabel}`}
        </button>
      ) : null}
      <p className="field-help" style={{ marginTop: 18 }}>
        Your payment provider verifies the payment. We never store your card
        details.
      </p>
    </form>
  );
}
