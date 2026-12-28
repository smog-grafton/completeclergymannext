import type { ReactNode } from "react";
import { AccountAuthForm, authHeadings, type AuthMode } from "./AccountAuthForm";

/** The same forms as the sign-in dialog, for direct links and shared addresses. */
export function AuthPage({ mode }: { mode: AuthMode }) {
  return <AuthPageLayout {...authHeadings[mode]}><AccountAuthForm mode={mode} /></AuthPageLayout>;
}

export function AuthPageLayout({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="page page--muted">
      <div className="content-width" style={{ maxWidth: 520 }}>
        <header className="page-intro page-intro--compact"><h1>{title}</h1><p>{text}</p></header>
        <div className="surface-panel surface-panel--form">{children}</div>
      </div>
    </section>
  );
}
