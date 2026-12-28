"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { useAuthDialog } from "@/components/account/AuthDialog";
import { formatPrice } from "@/components/books/BookCard";
import { PaymentDialog } from "@/components/page/PaymentDialog";
import { Dialog } from "@/components/ui/Dialog";
import { accountJson } from "@/lib/accountApi";
import styles from "./plans.module.css";

type Plan = { id: number; slug: string; name: string; description?: string; price: number | string; currency: string; billingInterval: string; features: string[]; isFeatured?: boolean };
type Membership = { status: string; endsAt?: string | null; plan?: { slug: string } | null };

const periods: Record<string, string> = { daily: "day", weekly: "week", monthly: "month", quarterly: "quarter", annual: "year", yearly: "year" };

function normaliseFeatures(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value !== "string") return [];
  try {
    const decoded: unknown = JSON.parse(value);
    if (Array.isArray(decoded) || typeof decoded === "string") return normaliseFeatures(decoded);
  } catch { /* A legacy comma-separated database value is handled below. */ }
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function SubscriptionPlans({ onActive }: { onActive?: () => void }) {
  const [plans, setPlans] = useState<Plan[]>();
  const [failed, setFailed] = useState(false);
  const [paying, setPaying] = useState<Plan | null>(null);
  const [active, setActive] = useState<Membership[]>([]);
  const { state, user } = useAccountAuth();
  const openAuth = useAuthDialog();

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const { data } = await accountJson<{ data: Array<Omit<Plan, "features"> & { features?: unknown }> }>("/subscription-plans");
      setPlans((Array.isArray(data) ? data : []).map((plan) => ({ ...plan, features: normaliseFeatures(plan.features) })));
    } catch {
      setFailed(true);
    }
  }, []);
  const loadMine = useCallback(async () => {
    try {
      const { data } = await accountJson<{ data: Membership[] }>("/account/subscriptions");
      setActive(data.filter((item) => item.status === "active" && (!item.endsAt || new Date(item.endsAt) > new Date())));
    } catch { /* Only used to mark the current plan. */ }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (state === "authenticated") void loadMine();
    else setActive([]);
  }, [loadMine, state, user?.id]);

  if (failed) return <div className="notice" role="alert">We could not load the membership plans. <button className="inline-link" onClick={() => void load()} type="button">Try again</button></div>;
  if (!plans) return <p role="status">Loading membership plans…</p>;
  if (!plans.length) return <p className="notice">There are no membership plans at the moment.</p>;

  const choose = (plan: Plan) => {
    if (state === "authenticated") setPaying(plan);
    else openAuth({ mode: "register", reason: `Create an account or sign in to join ${plan.name}.`, onDone: () => setPaying(plan) });
  };

  return (
    <>
      <div className={styles.plans} data-single={plans.length === 1 || undefined}>
        {plans.map((plan) => {
          const current = active.find((item) => item.plan?.slug === plan.slug);
          return (
            <section className={styles.plan} key={plan.id}>
              <div>
                {plan.isFeatured && plans.length > 1 ? <p className={styles.flag}>Most popular</p> : null}
                <h2>{plan.name}</h2>
                {plan.description ? <p className={styles.description}>{plan.description}</p> : null}
                <p className={styles.price}><strong>{formatPrice(Number(plan.price), plan.currency)}</strong> a {periods[plan.billingInterval] ?? plan.billingInterval}</p>
                {current ? (
                  <p className={styles.current}>You have this plan{current.endsAt ? ` until ${new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date(current.endsAt))}` : ""}.</p>
                ) : <button className="button" onClick={() => choose(plan)} type="button">Join {plan.name}</button>}
              </div>
              {plan.features.length ? <ul className={styles.features}>{plan.features.map((feature) => <li key={feature}>{feature}</li>)}</ul> : null}
            </section>
          );
        })}
      </div>
      {paying ? (
        <PaymentDialog
          amount={Number(paying.price)} currency={paying.currency} heading={`Join ${paying.name}`} kind="subscription"
          onClose={() => setPaying(null)} onPaid={() => { void loadMine(); onActive?.(); }} open slug={paying.slug} title={/member/i.test(paying.name) ? paying.name : `${paying.name} membership`}
        />
      ) : null}
    </>
  );
}

/** Lets somebody join from the page that asked for a membership. */
export function MembershipDialog({ open, onClose, onActive, reason }: { open: boolean; onClose: () => void; onActive?: () => void; reason?: string }) {
  return <Dialog description={reason} onClose={onClose} open={open} size="wide" title="Membership"><SubscriptionPlans onActive={onActive} /></Dialog>;
}
