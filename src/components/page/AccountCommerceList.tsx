"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import styles from "@/components/account/account.module.css";
import { day, methodOf, money, purposeOf, statusOf } from "@/components/account/records";
import Image from "@/components/media/EditorialImage";
import { MembershipDialog } from "@/components/page/SubscriptionPlans";
import { accountJson } from "@/lib/accountApi";

export type LibraryBook = {
  id: number;
  title: string;
  slug: string;
  cover?: string | null;
  authors?: string[];
  accessType?: string;
  permanentAccess?: boolean;
  lastRead?: { mode: string; percentage: number } | null;
  reader?: { available: boolean };
};
type Entry = {
  id?: number;
  reference?: string;
  number?: string;
  status?: string;
  purpose?: string;
  provider?: string;
  method?: string;
  amount?: string | number;
  total?: string | number;
  currency?: string;
  createdAt?: string;
  paidAt?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  plan?: { name: string } | null;
  items?: { title: string; quantity: number }[];
};
type Kind = "library" | "orders" | "payments" | "subscriptions";

const empty: Record<Kind, { title: string; text: string; href: string; link: string }> = {
  library: { title: "Your library is empty", text: "Books you buy, and books in your membership, are kept here.", href: "/books", link: "Browse books" },
  orders: { title: "You have no orders yet", text: "Books, episodes and memberships you order are listed here.", href: "/books", link: "Browse books" },
  payments: { title: "You have not made a payment yet", text: "Every payment is listed here with its reference.", href: "/books", link: "Browse books" },
  subscriptions: { title: "You do not have a membership", text: "Members can read every book in the member library.", href: "/subscriptions", link: "See membership plans" },
};

export function BookShelf({ books, heading: Heading = "h2" }: { books: LibraryBook[]; heading?: "h2" | "h3" }) {
  return (
    <ul className={styles.books}>
      {books.map((book) => {
        const progress = Math.round(book.lastRead?.percentage ?? 0);
        return (
          <li key={book.id}>
            {book.cover ? <Image alt="" className={styles.cover} height={135} src={book.cover} width={90} /> : <span className={styles.cover} />}
            <div>
              <Heading>{book.title}</Heading>
              {book.authors?.length ? <p>{book.authors.join(", ")}</p> : null}
              {book.lastRead ? <div aria-label={`${progress}% read`} className={styles.bar} role="img"><span style={{ width: `${progress}%` }} /></div> : null}
              <Link href={`/books/${book.slug}${book.reader?.available ? "/read" : ""}`}>{book.lastRead ? "Carry on reading" : book.reader?.available ? "Open the book" : "View the book"}</Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function AccountCommerceList({ kind }: { kind: Kind }) {
  const [records, setRecords] = useState<Array<Entry | LibraryBook>>();
  const [failed, setFailed] = useState(false);
  const [joining, setJoining] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      setRecords((await accountJson<{ data: Array<Entry | LibraryBook> }>(`/account/${kind}`, { cache: "no-store" })).data);
    } catch {
      setFailed(true);
    }
  }, [kind]);
  useEffect(() => { void load(); }, [load]);

  const plans = kind === "subscriptions" ? <MembershipDialog onActive={() => void load()} onClose={() => setJoining(false)} open={joining} /> : null;
  if (failed && !records) return <p className="notice" role="alert">We could not load this page. <button className="inline-link" onClick={() => void load()} type="button">Try again</button></p>;
  if (!records) return <p role="status">Loading…</p>;
  if (!records.length)
    return (
      <div className={styles.empty}>
        <h2>{empty[kind].title}</h2>
        <p>{empty[kind].text}</p>
        {kind === "subscriptions" ? <button className="button" onClick={() => setJoining(true)} type="button">{empty[kind].link}</button> : <Link className="button" href={empty[kind].href}>{empty[kind].link}</Link>}
        {plans}
      </div>
    );
  if (kind === "library") return <BookShelf books={records as LibraryBook[]} />;

  const entries = records as Entry[];
  const active = entries.some((entry) => entry.status === "active" && (!entry.endsAt || new Date(entry.endsAt) > new Date()));
  return (
    <>
      <ul className={styles.records}>
        {entries.map((entry, index) => {
          const ended = kind === "subscriptions" && entry.status === "active" && entry.endsAt && new Date(entry.endsAt) <= new Date();
          const status = statusOf(ended ? "expired" : entry.status, kind === "payments" ? { expired: "Timed out", pending: "Waiting for approval" } : {});
          const title = kind === "subscriptions" ? entry.plan?.name ?? "Membership" : entry.items?.length ? entry.items.map((item) => (item.quantity > 1 ? `${item.title} × ${item.quantity}` : item.title)).join(", ") : purposeOf(entry.purpose);
          const reference = entry.reference ?? entry.number;
          return (
            <li key={reference ?? entry.id ?? index}>
              <div>
                <h2>{title}</h2>
                <p><span className={styles.status} data-tone={status.tone}>{status.label}</span></p>
                {kind === "subscriptions" ? (entry.endsAt ? <p>{ended || entry.status !== "active" ? "Ended" : "Active until"} {day(entry.endsAt)}</p> : null) : <p>{[day(entry.paidAt ?? entry.createdAt), methodOf(entry.provider, entry.method)].filter(Boolean).join(", ")}</p>}
                {reference ? <p className={styles.fine}>Reference {reference}</p> : null}
              </div>
              {(entry.total ?? entry.amount) ? <div className={styles.amount}>{money(entry.total ?? entry.amount, entry.currency)}</div> : null}
            </li>
          );
        })}
      </ul>
      {kind === "subscriptions" ? <p style={{ marginTop: "1.5rem" }}><button className={active ? "button--secondary" : "button"} onClick={() => setJoining(true)} type="button">{active ? "Compare plans" : "Join again"}</button></p> : null}
      {plans}
    </>
  );
}
