"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import styles from "@/components/account/account.module.css";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { day, statusOf } from "@/components/account/records";
import { BookShelf, type LibraryBook } from "@/components/page/AccountCommerceList";
import { MembershipDialog } from "@/components/page/SubscriptionPlans";
import { percent } from "@/components/quiz/format";
import { accountJson } from "@/lib/accountApi";
import { eventWhen } from "@/lib/route-utils";
import type { QuizActivityItem } from "@/types/quiz";

type Membership = { id: number; status: string; endsAt?: string | null; plan?: { name: string } | null };
type Registration = { id: number; confirmationCode: string; status: string; paymentStatus: string; attendeeCount: number; event?: { title: string; slug: string; startsAt?: string } | null };
type Overview = { library: LibraryBook[] | null; registrations: Registration[] | null; memberships: Membership[] | null; quizzes: QuizActivityItem[] | null };

export function AccountDashboard() {
  const { user } = useAccountAuth();
  const [data, setData] = useState<Overview>();
  const [joining, setJoining] = useState(false);

  const load = useCallback(async () => {
    // Each part stands alone, so one failure never empties the whole page.
    const get = <T,>(path: string) => accountJson<{ data: T }>(`/account${path}`, { cache: "no-store" }).then((body) => body.data).catch(() => null);
    const [library, registrations, memberships, quizzes] = await Promise.all([get<LibraryBook[]>("/library"), get<Registration[]>("/registrations"), get<Membership[]>("/subscriptions"), get<QuizActivityItem[]>("/quizzes")]);
    setData({ library, registrations, memberships, quizzes });
  }, []);
  useEffect(() => { void load(); }, [load]);

  const missing = <p className="notice">We could not load this part. <button className="inline-link" onClick={() => void load()} type="button">Try again</button></p>;
  if (!data) return <><h1>Hello, {user?.name.split(" ")[0]}</h1><p role="status">Loading your account…</p></>;

  const membership = data.memberships?.find((item) => item.status === "active" && (!item.endsAt || new Date(item.endsAt) > new Date()));
  const upcoming = data.registrations?.filter((item) => item.event && item.status !== "cancelled" && (!item.event.startsAt || new Date(item.event.startsAt).getTime() > Date.now() - 86_400_000)) ?? [];
  const gift = data.quizzes?.find((item) => item.award?.status === "choosing");
  const played = data.quizzes?.filter((item) => item.completedAt).slice(0, 2) ?? [];

  return (
    <>
      <h1>Hello, {user?.name.split(" ")[0]}</h1>
      {gift ? (
        <ul className={styles.records} style={{ marginBottom: "2.5rem" }}>
          <li className={styles.waiting}><div><h2>You have a gift to open</h2><p>You won it in {gift.quiz?.title ?? "a Bible quiz"}.</p></div><Link href="/account/quizzes">Choose your gift</Link></li>
        </ul>
      ) : null}

      <section className={styles.block}>
        <div className={styles.blockHead}><h2>Your books</h2>{data.library?.length ? <Link className="text-link" href="/account/library">See all {data.library.length}</Link> : null}</div>
        {data.library === null ? missing : data.library.length ? <BookShelf books={data.library.slice(0, 2)} heading="h3" /> : <div className={styles.empty}><p style={{ marginTop: 0 }}>Books you buy, and books in your membership, are kept here.</p><Link className="button--secondary" href="/books">Browse books</Link></div>}
      </section>

      <section className={styles.block}>
        <div className={styles.blockHead}><h2>Bible quizzes</h2>{data.quizzes?.length ? <Link className="text-link" href="/account/quizzes">See all</Link> : null}</div>
        {data.quizzes === null ? missing : played.length ? (
          <ul className={styles.records}>{played.map((item) => <li key={item.id}><div><h3>{item.quiz?.title}</h3><p>{item.correct}/{item.total}, {percent(item.percentage ?? 0)} on {day(item.completedAt)}</p></div><Link className="button--secondary" href="/youth">Play more</Link></li>)}</ul>
        ) : <div className={styles.empty}><p style={{ marginTop: 0 }}>Test your Bible knowledge against the clock. Some quizzes have prizes.</p><Link className="button--secondary" href="/youth">Go to the Youth Hub</Link></div>}
      </section>

      <section className={styles.block}>
        <div className={styles.blockHead}><h2>Membership</h2>{data.memberships?.length ? <Link className="text-link" href="/account/subscriptions">See history</Link> : null}</div>
        {data.memberships === null ? missing : (
          <ul className={styles.records}>
            <li>
              <div><h3>{membership?.plan?.name ?? "You are not a member yet"}</h3><p>{membership ? (membership.endsAt ? `Active until ${day(membership.endsAt)}` : "Active") : "Members can read every book in the member library."}</p></div>
              {membership ? null : <button className="button--secondary" onClick={() => setJoining(true)} type="button">See plans</button>}
            </li>
          </ul>
        )}
      </section>

      <section className={styles.block}>
        <div className={styles.blockHead}><h2>Your events</h2><Link className="text-link" href="/events">All events</Link></div>
        {data.registrations === null ? missing : upcoming.length ? (
          <ul className={styles.records}>
            {upcoming.map((item) => {
              const when = item.event?.startsAt ? eventWhen(item.event.startsAt) : null;
              const status = item.paymentStatus === "pending" ? { label: "Waiting for payment", tone: "waiting" } : statusOf(item.status, { pending: "Waiting for confirmation" });
              return (
                <li key={item.id}>
                  <div>
                    <h3>{item.event?.title}</h3>
                    {when ? <p>{[when.date, when.time.toLowerCase()].filter(Boolean).join(", ")}</p> : null}
                    <p>Code <strong>{item.confirmationCode}</strong> for {item.attendeeCount === 1 ? "1 person" : `${item.attendeeCount} people`}</p>
                    <p><span className={styles.status} data-tone={status.tone}>{status.label}</span></p>
                  </div>
                  <Link className="button--secondary" href={`/events/${item.event?.slug}`}>Event details</Link>
                </li>
              );
            })}
          </ul>
        ) : <div className={styles.empty}><p style={{ margin: 0 }}>When you register for an event, your code is kept here.</p></div>}
      </section>
      <MembershipDialog onActive={() => void load()} onClose={() => setJoining(false)} open={joining} />
    </>
  );
}
