"use client";

import { useState, type FormEvent } from "react";
import styles from "@/components/account/account.module.css";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import Image from "@/components/media/EditorialImage";
import { clearErrorOnInput, Field, fieldErrors } from "@/components/ui/Field";
import { AccountApiError, accountJson } from "@/lib/accountApi";

const largestPhoto = 4 * 1024 * 1024;

export function AccountProfileForm() {
  const { user, refresh } = useAccountAuth();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function run(task: () => Promise<unknown>, done: string) {
    setPending(true);
    setNotice("");
    setProblem("");
    setErrors({});
    try {
      await task();
      await refresh();
      setNotice(done);
      return true;
    } catch (reason) {
      const fields = reason instanceof AccountApiError ? fieldErrors(reason.fields) : {};
      setErrors(fields);
      if (!["name", "email", "phone", "country", "password"].some((name) => fields[name])) setProblem(reason instanceof Error ? reason.message : "We could not save that. Please try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  function photo(file?: File) {
    if (file && file.size > largestPhoto) return setProblem("That photo is larger than 4 MB. Choose a smaller one.");
    const body = new FormData();
    if (file) body.append("avatar", file);
    void run(() => accountJson("/account/avatar", { method: file ? "POST" : "DELETE", body: file ? body : undefined }), file ? "Your photo is saved." : "Your photo is removed.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "").trim() || null;
    const password = String(data.get("password") ?? "");
    if (password && password.length < 12) return setErrors({ password: "Use at least 12 characters." });
    const saved = await run(() => accountJson("/account", {
      method: "PATCH",
      body: JSON.stringify({ name: text("name"), email: text("email"), phone: text("phone"), country: text("country"), marketing_consent: data.get("marketing_consent") === "on", ...(password ? { password, password_confirmation: password } : {}) }),
    }), "Your profile is saved.");
    const input = form.elements.namedItem("password");
    if (saved && input instanceof HTMLInputElement) input.value = "";
  }

  if (!user) return null;
  return (
    <form className="surface-panel surface-panel--form form-grid" noValidate onInput={clearErrorOnInput(setErrors)} onSubmit={submit}>
      <div className={`form-field form-field--full ${styles.photo}`}>
        {user.avatarUrl ? <Image alt="Your photo" height={88} src={user.avatarUrl} unoptimized width={88} /> : <span aria-hidden="true" className={styles.initial}>{user.name.trim().charAt(0).toUpperCase()}</span>}
        <div>
          <input accept="image/png,image/jpeg,image/webp" disabled={pending} id="profile-photo" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) photo(file); }} type="file" />
          <label className="button--secondary" htmlFor="profile-photo">{user.avatarUrl ? "Change photo" : "Add a photo"}</label>
          {user.avatarUrl ? <> <button className="inline-link" disabled={pending} onClick={() => photo()} style={{ marginLeft: "0.8rem" }} type="button">Remove</button></> : null}
          <p className="field-help">JPG, PNG or WebP, up to 4 MB. Only you can see it.</p>
        </div>
      </div>
      <Field autoComplete="name" defaultValue={user.name} error={errors.name} full={false} label="Full name" name="name" />
      <Field autoComplete="country-name" defaultValue={user.country ?? ""} error={errors.country} full={false} label="Country" name="country" />
      <Field autoComplete="email" defaultValue={user.email ?? ""} error={errors.email} full={false} help={user.email ? undefined : "Add one so you can reset a forgotten password."} label="Email address" name="email" type="email" />
      <Field autoComplete="tel" defaultValue={user.phone ?? ""} error={errors.phone} full={false} help="We use this number for payments and quiz prizes." inputMode="tel" label="Phone number" name="phone" type="tel" />
      <Field autoComplete="new-password" error={errors.password} help="Leave this empty to keep your current password. A new one needs at least 12 characters." label="New password" name="password" type="password" />
      <label className="check-field form-field--full"><input defaultChecked={Boolean(user.marketingConsent)} name="marketing_consent" type="checkbox" /><span>Send me occasional ministry updates by email or SMS.</span></label>
      {problem ? <p className="field-error form-field--full" role="alert">{problem}</p> : null}
      {notice ? <p className="notice notice--success form-field--full" role="status" style={{ margin: 0 }}>{notice}</p> : null}
      <div className="form-field form-field--full"><button className="button" disabled={pending} type="submit">{pending ? "Saving…" : "Save profile"}</button></div>
    </form>
  );
}
