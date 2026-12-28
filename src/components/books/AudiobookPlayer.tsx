"use client";

import Link from "next/link";
import { AuthLink } from "@/components/account/AuthDialog";
import { useEffect, useState } from "react";
import type { Book } from "@/types";
import { useAudioPlayback } from "@/components/media/AudioPlaybackProvider";
import { MediaPlaybackGate } from "@/components/media";
import { accountFetch } from "@/lib/accountApi";
import styles from "./books.module.css";

interface ChapterAudio {
  id: number;
  number: number;
  title: string;
  sourceId?: number;
  durationSeconds?: number;
}

export interface AudiobookPlayerProps {
  book: Pick<Book, "slug" | "title" | "chapters"> & { hasMedia?: boolean };
  initialChapter?: number;
  className?: string;
}

export function AudiobookPlayer({
  book,
  initialChapter = 1,
  className,
}: AudiobookPlayerProps) {
  const audio = useAudioPlayback();
  const [auto, setAuto] = useState(false);
  const [chapters, setChapters] = useState<ChapterAudio[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [attempt, retry] = useState(0);
  const [error, setError] = useState("");
  const classes = [styles.audiobookPlayer, className].filter(Boolean).join(" ");

  useEffect(() => {
    if (!book.hasMedia) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    let cancelled = false;
    async function load() {
      try {
        const response = await accountFetch(
          `/books/${encodeURIComponent(book.slug)}/reader`,
          { signal: AbortSignal.timeout(20000), cache: "no-store" },
        );
        if (!response.ok)
          throw new Error(
            response.status === 401 || response.status === 403
              ? "Sign in with an active purchase or subscription to listen to this edition."
              : "This audio edition is not available yet.",
          );
        const payload = (await response.json()) as {
          data?: {
            chapters?: Array<{
              id: number;
              number: number;
              title: string;
              audioSourceId?: number;
              audioDurationSeconds?: number;
            }>;
          };
        };
        const audioChapters = (payload.data?.chapters ?? [])
          .filter((chapter) => Boolean(chapter.audioSourceId))
          .map((chapter) => ({
            id: chapter.id,
            number: chapter.number,
            title: chapter.title,
            sourceId: chapter.audioSourceId,
            durationSeconds: chapter.audioDurationSeconds,
          }));
        if (!cancelled) {
          setChapters(audioChapters);
          let resume = initialChapter;
          try {
            resume =
              Number(localStorage.getItem("cc.chapter." + book.slug)) ||
              initialChapter;
          } catch {}
          setActiveIndex(
            Math.max(
              0,
              audioChapters.findIndex((chapter) => chapter.number === resume),
            ),
          );
        }
      } catch (reason) {
        if (!cancelled)
          setError(
            reason instanceof Error
              ? reason.message
              : "The audio edition could not be opened.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [book.slug, book.hasMedia, initialChapter, attempt]);

  useEffect(() => {
    const index = chapters.findIndex(
      (chapter) => chapter.sourceId === audio.active?.sourceId,
    );
    if (index >= 0) {
      setAuto(false);
      setActiveIndex(index);
    }
  }, [chapters, audio.active?.sourceId]);

  if (loading)
    return (
      <div className="surface-panel" aria-busy="true">
        <p className={styles.bookEyebrow}>Opening audio edition</p>
        <p>Checking your access…</p>
      </div>
    );
  if (error)
    return (
      <div className="empty-state">
        <h2>{book.title}</h2>
        <Link className="text-link" href={"/books/" + book.slug}>
          View book and access options →
        </Link>
        <p>{error}</p>
        {error.startsWith("Sign in") ? (
          <p style={{ marginTop: 24 }}>
            <AuthLink
              className="button"
              next={`/books/${book.slug}/audio`}
              onDone={() => retry((i) => i + 1)}
              reason="Sign in to listen to this audiobook."
            >
              Sign in
            </AuthLink>
          </p>
        ) : (
          <button
            className="button--secondary"
            type="button"
            onClick={() => retry((i) => i + 1)}
          >
            Try again
          </button>
        )}
      </div>
    );
  const chapter = chapters[activeIndex];
  if (!chapter && !book.hasMedia)
    return (
      <p className={styles.catalogueEmpty}>
        An audio edition is not available for this book yet.{" "}
        <Link className="text-link" href={"/books/" + book.slug}>
          View available editions →
        </Link>
      </p>
    );

  function goTo(index: number) {
    if (!chapters[index]) return;
    try {
      localStorage.setItem(
        "cc.chapter." + book.slug,
        String(chapters[index].number),
      );
    } catch {}
    setAuto(true);
    setActiveIndex(index);
  }
  const fraction =
    chapter && audio.active?.sourceId === chapter.sourceId && audio.duration
      ? audio.currentTime / audio.duration
      : 0;
  const total = chapters.reduce(
    (sum, item) => sum + (item.durationSeconds || 0),
    0,
  );
  const elapsed =
    chapters
      .slice(0, activeIndex)
      .reduce((sum, item) => sum + (item.durationSeconds || 0), 0) +
    fraction * (chapter?.durationSeconds || 0);
  const percent =
    total && chapters.every((c) => c.durationSeconds)
      ? Math.floor((100 * elapsed) / total)
      : chapters.length
        ? Math.floor((100 * (activeIndex + fraction)) / chapters.length)
        : 0;
  return (
    <section className={classes} aria-label={`Audiobook for ${book.title}`}>
      <header className={styles.audiobookHeader}>
        <Link className="text-link" href={"/books/" + book.slug}>
          ← Back to book
        </Link>
        <p className={styles.bookEyebrow}>Audio edition</p>
        <h1>{book.title}</h1>
        {chapter ? (
          <p>
            Chapter {chapter.number}: {chapter.title}
          </p>
        ) : (
          <p>Complete edition</p>
        )}
      </header>
      {chapter?.sourceId ? (
        <MediaPlaybackGate
          key={chapter.sourceId}
          sourceId={chapter.sourceId}
          title={`Chapter ${chapter.number}: ${chapter.title}`}
          artist={book.title}
          kind="audio"
          autoPlay={auto}
          queue={chapters.slice(activeIndex + 1).map((item) => ({
            chapter: item.number,
            bookSlug: book.slug,
            sourceId: item.sourceId!,
            title: "Chapter " + item.number + ": " + item.title,
          }))}
        />
      ) : (
        <MediaPlaybackGate
          manifestEndpoint={`/books/${encodeURIComponent(book.slug)}`}
          title={book.title}
          artist="Complete Clergyman audiobook"
          kind="audio"
        />
      )}
      {chapter && (
        <div style={{ marginBlock: "1.5rem" }}>
          <progress
            aria-label="Audiobook progress"
            value={percent}
            max={100}
            style={{ width: "100%", accentColor: "var(--brand-burgundy)" }}
          />
          <div className={styles.chapterNavigation}>
            <button
              type="button"
              className="text-link"
              disabled={!activeIndex}
              onClick={() => goTo(activeIndex - 1)}
            >
              ← Previous chapter
            </button>
            <span>
              {activeIndex + 1} of {chapters.length} · {percent}%
            </span>
            <button
              type="button"
              className="text-link"
              disabled={activeIndex >= chapters.length - 1}
              onClick={() => goTo(activeIndex + 1)}
            >
              Next chapter →
            </button>
          </div>
        </div>
      )}
      {chapters.length ? (
        <ol className={styles.audiobookChapterList}>
          {chapters.map((item, index) => (
            <li key={item.id}>
              <button
                className={
                  index === activeIndex ? styles.audiobookChapterActive : ""
                }
                type="button"
                onClick={() => goTo(index)}
                aria-current={index === activeIndex ? "true" : undefined}
              >
                <span>
                  <strong>Chapter {item.number}</strong>
                  <span>{item.title}</span>
                </span>
                <time>
                  {item.durationSeconds
                    ? formatDuration(item.durationSeconds)
                    : ""}
                </time>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

function formatDuration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
