"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccountApiError, accountJson, saveAccessToken } from "@/lib/accountApi";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { clearErrorOnInput, Field, fieldErrors } from "@/components/ui/Field";

export type AuthMode = "login" | "register" | "forgot";

export const authHeadings: Record<AuthMode, { title: string; text: string }> = {
  login: { title: "Sign in", text: "Open your library, quizzes, events and membership." },
  register: { title: "Create your account", text: "It is free. Use an email address, a phone number, or both." },
  forgot: { title: "Forgot your password?", text: "Enter your email address and we will send you a link to choose a new one." },
};

const paths: Record<AuthMode, string> = { login: "/login", register: "/register", forgot: "/forgot-password" };

/** Only paths on this site, so a crafted link cannot send somebody elsewhere. */
function safeDestination(next: string | null): string {
  return next?.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/account";
}

export function AccountAuthForm({ mode, onDone, onModeChange }: { mode: AuthMode; onDone?: () => void; onModeChange?: (mode: AuthMode) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState("");
  const searchParams = useSearchParams();
  const router = useRouter();
  const { state, refresh } = useAccountAuth();
  const next = searchParams.get("next");
  const onPage = !onDone;

  // Somebody already signed in has no use for these pages.
  useEffect(() => {
    if (onPage && state === "authenticated") router.replace(safeDestination(next));
  }, [next, onPage, router, state]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const password = String(data.get("password") ?? "");
    const missing: Record<string, string> = {};
    if (mode === "login" && !text("login")) missing.login = "Enter your email address or phone number.";
    if (mode === "register" && !text("name")) missing.name = "Enter your name.";
    if (mode === "register" && !text("email") && !text("phone")) missing.phone = "Enter a phone number or an email address.";
    if (mode === "forgot" && !text("email")) missing.email = "Enter your email address.";
    if (mode === "register" && password.length < 12) missing.password = "Use at least 12 characters.";
    if (mode === "login" && !password) missing.password = "Enter your password.";
    setErrors(missing);
    setProblem("");
    if (Object.keys(missing).length) {
      event.currentTarget.querySelector<HTMLInputElement>(`[name="${Object.keys(missing)[0]}"]`)?.focus();
      return;
    }

    setPending(true);
    try {
      if (mode === "forgot") {
        setSent((await accountJson<{ message: string }>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: text("email") }) })).message);
        return;
      }
      const payload = mode === "login"
        ? { login: text("login"), password }
        : { name: text("name"), email: text("email") || null, phone: text("phone") || null, password, password_confirmation: password, marketing_consent: data.get("marketing_consent") === "on" };
      const body = await accountJson<{ data: { token: string } }>(`/auth/${mode}`, { method: "POST", body: JSON.stringify(payload) });
      saveAccessToken(body.data.token);
      await refresh();
      // On the pages, the effect above moves on once the account has loaded.
      onDone?.();
    } catch (reason) {
      const fields = reason instanceof AccountApiError ? fieldErrors(reason.fields) : {};
      setErrors(fields);
      if (!Object.keys(fields).length) setProblem(reason instanceof AccountApiError && reason.status === 429 ? "Too many tries. Wait a minute, then try again." : reason instanceof Error ? reason.message : "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const switchTo = (target: AuthMode, label: ReactNode) => onModeChange
    ? <button className="inline-link" onClick={() => onModeChange(target)} type="button">{label}</button>
    : <Link className="inline-link" href={paths[target] + (next ? `?next=${encodeURIComponent(next)}` : "")}>{label}</Link>;

  if (sent)
    return (
      <div role="status">
        <p style={{ marginTop: 0 }}>{sent}</p>
        <p>The link works for one hour. If nothing arrives, look in your spam folder. If your account only has a phone number, contact us and we will help you.</p>
        <p style={{ marginBottom: 0 }}>{switchTo("login", "Back to sign in")}</p>
      </div>
    );

  return (
    <form className="auth-form" noValidate onInput={clearErrorOnInput(setErrors)} onSubmit={submit}>
      {mode === "register" ? <Field autoComplete="name" error={errors.name} label="Full name" name="name" /> : null}
      {mode === "register" ? <Field autoComplete="tel" error={errors.phone} inputMode="tel" label="Phone number" name="phone" placeholder="0772 123456" type="tel" /> : null}
      {mode === "login" ? <Field autoCapitalize="none" autoComplete="username" error={errors.login} label="Email address or phone number" name="login" /> : (
        <Field autoComplete="email" error={errors.email} help={mode === "register" ? "Optional if you gave a phone number. We need it to reset a forgotten password." : undefined} label="Email address" name="email" type="email" />
      )}
      {mode !== "forgot" ? <Field autoComplete={mode === "register" ? "new-password" : "current-password"} error={errors.password} help={mode === "register" ? "At least 12 characters. Three or four words together work well." : undefined} label={mode === "register" ? "Choose a password" : "Password"} name="password" type="password" /> : null}
      {mode === "login" ? <p className="auth-form__forgot">{switchTo("forgot", "Forgot your password?")}</p> : null}
      {mode === "register" ? <label className="check-field"><input name="marketing_consent" type="checkbox" /><span>Send me occasional ministry updates by email or SMS.</span></label> : null}
      {problem ? <p className="field-error" role="alert">{problem}</p> : null}
      <button aria-busy={pending} className="button" disabled={pending} type="submit">{pending ? "Please wait…" : mode === "login" ? "Sign in" : mode === "register" ? "Create account" : "Send the link"}</button>
      <p className="auth-form__switch">
        {mode === "login" ? <>New here? {switchTo("register", "Create a free account")}</> : mode === "register" ? <>Already have an account? {switchTo("login", "Sign in")}</> : switchTo("login", "Back to sign in")}
      </p>
    </form>
  );
}
