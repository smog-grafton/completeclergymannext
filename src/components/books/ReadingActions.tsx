"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { accountJson } from "@/lib/accountApi";
import { labels, startMode, type Mode } from "@/components/reader/types";
import styles from "./books.module.css";
type Decision = {
  canAccess: boolean;
  accessType: string;
  reader: {
    modes: Mode[];
    sample: boolean;
    preferred: Mode | "auto";
    epubLayout?: string;
  };
  lastRead?: { mode: Mode; percentage: number };
};
export function ReadingActions({
  slug,
  price,
  hasAudio,
  preview,
  legacyReader,
  legacyText,
  purchasable,
}: {
  legacyReader?: { available: boolean; flipbookEnabled: boolean };
  legacyText: boolean;
  purchasable: boolean;
  slug: string;
  price: string;
  hasAudio: boolean;
  preview?: string;
}) {
  const { state } = useAccountAuth();
  const [decision, set] = useState<Decision>();
  const [mode, choose] = useState<Mode>();
  const [error, fail] = useState(false);
  const [reload, retry] = useState(0);
  useEffect(() => {
    if (state === "loading") return;
    let valid = true;
    fail(false);
    accountJson<{ data: Decision }>(`/books/${slug}/access`, {
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    })
      .then(({ data }) => {
        if (!valid) return;
        // Keep earlier PDF and written editions usable during a staged API rollout.
        if (!data.reader?.modes) {
          const modes: Mode[] = legacyReader?.available
            ? legacyReader.flipbookEnabled
              ? ["flipbook", "pdf"]
              : ["pdf"]
            : [];
          if (legacyText || (!modes.length && !hasAudio))
            modes.push("chapters");
          data.reader = { modes, sample: false, preferred: "auto" };
        }
        set(data);
        const local =
          state === "unauthenticated"
            ? (localStorage.getItem("cc-mode:" + slug) as Mode)
            : undefined;
        choose(
          startMode(
            data.reader.modes,
            undefined,
            data.lastRead?.mode ?? local,
            data.reader.preferred,
            innerWidth < 760,
            data.reader.epubLayout === "fixed",
          ),
        );
      })
      .catch(() => {
        if (valid) fail(true);
      });
    return () => {
      valid = false;
    };
  }, [slug, state, reload, legacyReader, legacyText, hasAudio]);
  if (error)
    return (
      <button
        className={styles.bookSecondaryAction}
        onClick={() => retry((v) => v + 1)}
      >
        Check access again
      </button>
    );
  if (!decision) return <p role="status">Checking your editions…</p>;
  const { reader, canAccess, accessType, lastRead } = decision;
  const href = `/books/${slug}/read`;
  const continuing =
    !!lastRead ||
    (state === "unauthenticated" && !!localStorage.getItem("cc-mode:" + slug));
  const membership =
    ["member", "subscription"].includes(accessType) ||
    (accessType === "purchase_or_subscription" && !purchasable);
  return (
    <div className={styles.readChoices}>
      {!canAccess && (
        <div className={styles.formats}>
          {[
            ...reader.modes.map((m) =>
              m === "chapters" ? "Online reading" : labels[m],
            ),
            ...(hasAudio ? ["Audiobook"] : []),
          ].join(" · ")}
        </div>
      )}
      {(!reader.modes.length && !hasAudio) ||
      (!canAccess && !membership && !purchasable) ? (
        <p>This edition is currently unavailable.</p>
      ) : canAccess && mode ? (
        <>
          {reader.modes.length > 1 ? (
            <div
              role="group"
              aria-label="Reading format"
              className={styles.editionPicker}
            >
              {reader.modes.map((m) => (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  onClick={() => choose(m)}
                >
                  {labels[m]}
                </button>
              ))}
            </div>
          ) : null}
          <Link
            className={styles.bookPrimaryAction}
            href={href + "?format=" + mode}
          >
            {continuing
              ? "Continue reading"
              : "Read " + (mode === "chapters" ? "book" : labels[mode])}{" "}
            <span aria-hidden>→</span>
          </Link>
        </>
      ) : !canAccess ? (
        <>
          <Link
            href={membership ? "/subscriptions" : `/checkout?book=${slug}`}
            className={styles.bookPrimaryAction}
          >
            {membership ? "Explore memberships" : "Buy for " + price}
          </Link>
          {accessType === "purchase_or_subscription" && !membership ? (
            <Link className={styles.bookSecondaryAction} href="/subscriptions">
              View membership options
            </Link>
          ) : null}
          {reader.sample || preview ? (
            <Link
              className={styles.bookSecondaryAction}
              href={reader.sample ? href + "?sample=1" : preview!}
            >
              Read a sample
            </Link>
          ) : null}
          {state === "unauthenticated" ? (
            <Link
              href={`/login?next=${encodeURIComponent("/books/" + slug)}`}
              className="text-link"
            >
              Already own it? Sign in
            </Link>
          ) : null}
        </>
      ) : !hasAudio ? (
        <p>This edition is currently unavailable.</p>
      ) : null}
      {canAccess && hasAudio ? (
        <Link
          className={styles.bookSecondaryAction}
          href={`/books/${slug}/audio`}
        >
          Listen to audiobook
        </Link>
      ) : null}
    </div>
  );
}
