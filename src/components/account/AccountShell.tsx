"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "@/components/media/EditorialImage";
import { AccountAuthForm, authHeadings, type AuthMode } from "@/components/page/AccountAuthForm";
import { useAccountAuth } from "./AccountAuthProvider";
import styles from "./account.module.css";

const pages = [
  { href: "/account", label: "Overview" },
  { href: "/account/library", label: "My library" },
  { href: "/account/quizzes", label: "Quiz activity" },
  { href: "/account/subscriptions", label: "Membership" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/payments", label: "Payments" },
  { href: "/account/profile", label: "Profile" },
];

/** Every account page shares this frame, and asks for sign-in in place. */
export function AccountShell({ children }: { children: ReactNode }) {
  const { state, user, signOut } = useAccountAuth();
  const [mode, setMode] = useState<AuthMode>("login");
  const nav = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const router = useRouter();

  // On phones the row scrolls sideways, so bring the current page into view.
  useEffect(() => {
    const current = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (current && nav.current) nav.current.scrollLeft = current.offsetLeft - 24;
  }, [pathname, state]);

  if (state === "unauthenticated")
    return (
      <div className={styles.gate}>
        <header className="page-intro page-intro--compact"><h1>{authHeadings[mode].title}</h1><p>{authHeadings[mode].text}</p></header>
        <div className="surface-panel surface-panel--form"><AccountAuthForm key={mode} mode={mode} onDone={() => undefined} onModeChange={setMode} /></div>
      </div>
    );
  if (state !== "authenticated" || !user) return <p role="status" style={{ minHeight: "20rem" }}>Opening your account…</p>;

  return (
    <div className={styles.shell}>
      <div className={styles.side}>
        <div className={styles.person}>
          {user.avatarUrl ? <Image alt="" height={52} src={user.avatarUrl} unoptimized width={52} /> : <span aria-hidden="true" className={styles.initial}>{user.name.trim().charAt(0).toUpperCase()}</span>}
          <div><strong>{user.name}</strong><span>{user.email ?? user.phone}</span></div>
        </div>
        <nav aria-label="Your account" className={styles.nav} ref={nav}>
          {pages.map((page) => <Link aria-current={pathname === page.href ? "page" : undefined} href={page.href} key={page.href}>{page.label}</Link>)}
          <button onClick={() => void signOut().then(() => router.replace("/"))} type="button">Sign out</button>
        </nav>
      </div>
      <div className={styles.main}>{children}</div>
    </div>
  );
}
