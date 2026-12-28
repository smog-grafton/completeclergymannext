"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthLink } from "@/components/account/AuthDialog";
import { Field, fieldErrors } from "@/components/ui/Field";
import { AccountApiError, accountJson } from "@/lib/accountApi";

export function PasswordResetForm() {
  const params = useSearchParams();
  const token = params.get("token");
  const email = params.get("email");
  const [error, setError] = useState("");
  const [linkProblem, setLinkProblem] = useState(token && email ? "" : "This reset link is not complete. Open it again from the email, or request a new one.");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    if (password.length < 12) return setError("Use at least 12 characters.");
    setPending(true);
    setError("");
    try {
      await accountJson("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, email, password, password_confirmation: password }) });
      setDone(true);
    } catch (reason) {
      const fields = reason instanceof AccountApiError ? fieldErrors(reason.fields) : {};
      if (fields.email || fields.token) setLinkProblem(fields.email ?? fields.token);
      else setError(fields.password ?? (reason instanceof Error ? reason.message : "Please try again."));
    } finally {
      setPending(false);
    }
  }

  if (done) return <div role="status"><p style={{ marginTop: 0 }}>Your password was changed.</p><AuthLink className="button" next="/account">Sign in</AuthLink></div>;
  if (linkProblem) return <div role="alert"><p style={{ marginTop: 0 }}>{linkProblem}</p><Link className="button" href="/forgot-password">Request a new link</Link></div>;
  return (
    <form className="auth-form" noValidate onSubmit={submit}>
      <input autoComplete="username" name="email" readOnly type="hidden" value={email ?? ""} />
      <Field autoComplete="new-password" error={error} help="At least 12 characters. Three or four words together work well." label="New password" name="password" onChange={() => setError("")} type="password" />
      <button className="button" disabled={pending} type="submit">{pending ? "Please wait…" : "Save new password"}</button>
    </form>
  );
}
