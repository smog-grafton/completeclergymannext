import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AccountShell } from "@/components/account/AccountShell";

export const metadata: Metadata = { title: "Your account", robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <section className="page page--muted"><div className="content-width"><AccountShell>{children}</AccountShell></div></section>;
}
