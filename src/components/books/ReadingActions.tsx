"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { useAuthDialog } from "@/components/account/AuthDialog";
import { PaymentDialog } from "@/components/page/PaymentDialog";
import { MembershipDialog } from "@/components/page/SubscriptionPlans";
import { labels, startMode, type Mode } from "@/components/reader/types";
import { accountJson } from "@/lib/accountApi";
import { formatPrice } from "./BookCard";
import styles from "./books.module.css";

type Decision = {
  canAccess: boolean;
  accessType: string;
  reader: { modes: Mode[]; sample: boolean; preferred: Mode | "auto"; epubLayout?: string };
  lastRead?: { mode: Mode; percentage: number };
};

interface ReadingActionsProps {
  slug: string;
  title: string;
  price: { amount: number; currency: string };
  hasAudio: boolean;
  preview?: string;
  legacyReader?: { available: boolean; flipbookEnabled: boolean };
  legacyText: boolean;
}

export function ReadingActions({ slug, title, price, hasAudio, preview, legacyReader, legacyText }: ReadingActionsProps) {
  const { state } = useAccountAuth();
  const openAuth = useAuthDialog();
  const [decision, setDecision] = useState<Decision>();
  const [mode, setMode] = useState<Mode>();
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  // "wanted" waits for the new account's access, in case the book is already theirs.
  const [buying, setBuying] = useState<"wanted" | "open" | null>(null);
  const [joining, setJoining] = useState(false);
  const recheck = () => setVersion((value) => value + 1);

  useEffect(() => {
    if (state === "loading") return;
    let valid = true;
    setError(false);
    accountJson<{ data: Decision }>(`/books/${slug}/access`, { signal: AbortSignal.timeout(15000), cache: "no-store" })
      .then(({ data }) => {
        if (!valid) return;
        // Keep earlier PDF and written editions usable during a staged API rollout.
        if (!data.reader?.modes) {
          const modes: Mode[] = legacyReader?.available ? (legacyReader.flipbookEnabled ? ["flipbook", "pdf"] : ["pdf"]) : [];
          if (legacyText || (!modes.length && !hasAudio)) modes.push("chapters");
          data.reader = { modes, sample: false, preferred: "auto" };
        }
        setDecision(data);
        setBuying((current) => (current === "wanted" ? (data.canAccess ? null : "open") : current));
        const local = state === "unauthenticated" ? (localStorage.getItem("cc-mode:" + slug) as Mode) : undefined;
        setMode(startMode(data.reader.modes, undefined, data.lastRead?.mode ?? local, data.reader.preferred, innerWidth < 760, data.reader.epubLayout === "fixed"));
      })
      .catch(() => { if (valid) setError(true); });
    return () => { valid = false; };
  }, [slug, state, version, legacyReader, legacyText, hasAudio]);

  const purchasable = price.amount > 0;

  function buy() {
    if (state === "authenticated") setBuying("open");
    else openAuth({ mode: "register", reason: "Create an account or sign in so the book stays in your library.", onDone: () => { setBuying("wanted"); recheck(); } });
  }

  function options() {
    if (error) return <button className={styles.bookSecondaryAction} onClick={recheck} type="button">Check again</button>;
    if (!decision) return <p role="status">Checking your editions…</p>;
    const { reader, canAccess, accessType, lastRead } = decision;
    const href = `/books/${slug}/read`;
    const membership = ["member", "subscription"].includes(accessType) || (accessType === "purchase_or_subscription" && !purchasable);
    const unavailable = (!reader.modes.length && !hasAudio) || (!canAccess && !membership && !purchasable);
    if (unavailable) return <p>This edition is currently unavailable.</p>;

    if (canAccess) {
      const continuing = Boolean(lastRead) || (state === "unauthenticated" && Boolean(localStorage.getItem("cc-mode:" + slug)));
      return (
        <>
          {mode ? (
            <>
              {reader.modes.length > 1 ? (
                <div aria-label="Reading format" className={styles.editionPicker} role="group">
                  {reader.modes.map((item) => <button aria-pressed={mode === item} key={item} onClick={() => setMode(item)} type="button">{labels[item]}</button>)}
                </div>
              ) : null}
              <Link className={styles.bookPrimaryAction} href={`${href}?format=${mode}`}>{continuing ? "Continue reading" : `Read ${mode === "chapters" ? "book" : labels[mode]}`}</Link>
            </>
          ) : null}
          {hasAudio ? <Link className={mode ? styles.bookSecondaryAction : styles.bookPrimaryAction} href={`/books/${slug}/audio`}>Listen to audiobook</Link> : null}
        </>
      );
    }

    const formats = [...reader.modes.map((item) => (item === "chapters" ? "Online reading" : labels[item])), ...(hasAudio ? ["Audiobook"] : [])];
    return (
      <>
        <div className={styles.formats}>{formats.join(", ")}</div>
        {membership
          ? <button className={styles.bookPrimaryAction} onClick={() => setJoining(true)} type="button">Read with a membership</button>
          : <button className={styles.bookPrimaryAction} onClick={buy} type="button">Buy for {formatPrice(price.amount, price.currency)}</button>}
        {accessType === "purchase_or_subscription" && !membership ? <button className={styles.bookSecondaryAction} onClick={() => setJoining(true)} type="button">Or read it with a membership</button> : null}
        {reader.sample || preview ? <Link className={styles.bookSecondaryAction} href={reader.sample ? `${href}?sample=1` : preview!}>Read a sample</Link> : null}
        {state === "unauthenticated" ? <p style={{ margin: 0 }}>Already have it? <button className="inline-link" onClick={() => openAuth({ reason: "Sign in to open your books.", onDone: recheck })} type="button">Sign in</button></p> : null}
      </>
    );
  }

  return (
    <div className={styles.readChoices}>
      {options()}
      <PaymentDialog amount={price.amount} currency={price.currency} heading="Buy this book" kind="book" onClose={() => setBuying(null)} onPaid={recheck} open={buying === "open"} slug={slug} title={title} />
      <MembershipDialog onActive={recheck} onClose={() => setJoining(false)} open={joining} reason={`Members can read ${title} and the rest of the member library.`} />
    </div>
  );
}
