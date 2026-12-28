"use client";

import { useState, type FormEvent } from "react";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { PaymentDialog } from "@/components/page/PaymentDialog";
import type { PaymentCheckoutProps } from "@/components/page/PaymentCheckout";
import { clearErrorOnInput, Field } from "@/components/ui/Field";
import styles from "./give.module.css";

const minimum = 500;

export function GiveForm({ suggestedAmounts, currency = "UGX" }: { suggestedAmounts: Array<{ amount: number; currency: string }>; currency?: string }) {
  const { user } = useAccountAuth();
  const [amount, setAmount] = useState(suggestedAmounts[1]?.amount ?? suggestedAmounts[0]?.amount ?? 50000);
  const [frequency, setFrequency] = useState<"one_time" | "monthly">("one_time");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [gift, setGift] = useState<PaymentCheckoutProps["donation"]>();
  const format = (value: number) => new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const missing: Record<string, string> = {};
    if (amount < minimum) missing.amount = `Enter ${format(minimum)} or more.`;
    if (!/^\S+@\S+\.\S+$/.test(text("email"))) missing.email = "Enter your email address.";
    setErrors(missing);
    if (Object.keys(missing).length) return event.currentTarget.querySelector<HTMLInputElement>(`[name="${Object.keys(missing)[0]}"]`)?.focus();
    setGift({ name: text("name") || undefined, email: text("email"), phone: user?.phone ?? undefined, frequency, isAnonymous: form.get("anonymous") === "on" });
  }

  return (
    <>
      <form className={`surface-panel surface-panel--form ${styles.form}`} key={user?.id ?? "guest"} noValidate onInput={clearErrorOnInput(setErrors)} onSubmit={submit}>
        <fieldset>
          <legend>How much would you like to give?</legend>
          <div className={styles.amounts}>
            {suggestedAmounts.map((item) => (
              <label key={item.amount}><input checked={amount === item.amount} name="suggested" onChange={() => setAmount(item.amount)} type="radio" /><span>{format(item.amount)}</span></label>
            ))}
          </div>
          <Field error={errors.amount} inputMode="numeric" label={`Or another amount (${currency})`} min={minimum} name="amount" onChange={(event) => setAmount(Number(event.target.value))} type="number" value={amount || ""} />
        </fieldset>
        <fieldset>
          <legend>How often?</legend>
          <div className={styles.amounts}>
            <label><input checked={frequency === "one_time"} name="frequency" onChange={() => setFrequency("one_time")} type="radio" /><span>Once</span></label>
            <label><input checked={frequency === "monthly"} name="frequency" onChange={() => setFrequency("monthly")} type="radio" /><span>Every month</span></label>
          </div>
          {frequency === "monthly" ? <p className="field-help">We never charge you automatically. You pay the first gift now and choose each month whether to give again.</p> : null}
        </fieldset>
        <fieldset>
          <legend>Your details</legend>
          <div className="form-grid">
            <Field autoComplete="name" defaultValue={user?.name} full={false} label="Name (optional)" name="name" />
            <Field autoComplete="email" defaultValue={user?.email ?? ""} error={errors.email} full={false} label="Email address" name="email" type="email" />
          </div>
          <label className="check-field" style={{ marginTop: "1rem" }}><input name="anonymous" type="checkbox" /><span>Do not show my name if donors are ever listed.</span></label>
        </fieldset>
        <button className="button" type="submit">Give {format(amount || 0)}</button>
      </form>
      <PaymentDialog amount={amount} currency={currency} donation={gift} heading="Complete your gift" kind="donation" onClose={() => setGift(undefined)} open={Boolean(gift)} title={frequency === "monthly" ? "First monthly gift" : "Your gift"} />
    </>
  );
}
