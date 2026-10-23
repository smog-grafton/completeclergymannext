"use client";

import { useEffect, useState } from "react";
import { apiOrigin } from "@/lib/accountApi";
import { formatPrice } from "@/components/books";
import { PaymentCheckout } from "@/components/page/PaymentCheckout";

type Plan = { id: number; slug: string; name: string; description?: string; price: number | string; currency: string; billingInterval: string; accessScope: string; features: string[]; isFeatured?: boolean };
type PlanWire = Omit<Plan, "features"> & { features?: unknown };

const periodLabel = (interval: string) => ({ daily: "day", weekly: "week", monthly: "month", quarterly: "quarter", annual: "year" }[interval] ?? interval);

function normaliseFeatures(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value !== "string") return [];
  try {
    const decoded = JSON.parse(value);
    if (Array.isArray(decoded)) return normaliseFeatures(decoded);
    if (typeof decoded === "string") return normaliseFeatures(decoded);
  } catch { /* A legacy comma-separated database value is handled below. */ }
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function toPlan(value: PlanWire): Plan {
  return { ...value, features: normaliseFeatures(value.features) };
}

export function SubscriptionPlans() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Plan | null>(null);

  useEffect(() => {
    fetch(`${apiOrigin()}/api/v1/subscription-plans`, { headers: { Accept: "application/json" } })
      .then(async (response) => response.ok ? response.json() as Promise<{ data: PlanWire[] }> : Promise.reject(new Error("Membership plans could not be loaded.")))
      .then((payload) => setPlans((Array.isArray(payload.data) ? payload.data : []).map(toPlan)))
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false));
  }, []);

  if (selected) return <><button className="button--secondary" type="button" onClick={() => setSelected(null)} style={{ marginBottom: 20 }}>← Choose another plan</button><PaymentCheckout kind="subscription" slug={selected.slug} title={`${selected.name} membership`} amount={Number(selected.price)} currency={selected.currency} /></>;
  if (loading) return <div className="surface-panel" aria-busy="true"><p>Loading membership plans…</p></div>;
  if (error && !plans.length) return <div className="empty-state"><h2>Membership plans unavailable</h2><p>{error}</p></div>;
  return <><p className="field-help">Choose a plan, then select a secure provider. Membership access becomes active only after provider verification.</p>{error ? <p className="field-error" role="alert">{error}</p> : null}<div className="grid-3">{plans.map((plan) => <section className="surface-panel" key={plan.id}>{plan.isFeatured ? <p className="eyebrow" style={{ color: "var(--accent)" }}>Recommended</p> : <p className="eyebrow">{plan.billingInterval}</p>}<h2 style={{ marginTop: 0 }}>{plan.name}</h2><p>{plan.description}</p><p style={{ fontFamily: "var(--heading-font)", fontSize: "2rem", margin: "20px 0 6px" }}>{formatPrice(Number(plan.price), plan.currency)}</p><p className="field-help">per {periodLabel(plan.billingInterval)}</p>{plan.features.length ? <ul>{plan.features.map((feature) => <li key={feature}>{feature}</li>)}</ul> : null}<button className="button" onClick={() => setSelected(plan)} type="button">Choose membership</button></section>)}</div></>;
}
