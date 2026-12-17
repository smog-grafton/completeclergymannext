import Link from "next/link";
import { useEffect, useRef, useMemo, useState } from "react";
import { clamp, hit, type Manifest, type ViewProps } from "./types";
import s from "./reader.module.css";
import { RichText } from "@/components/page/RichText";
export function TextView({
  data,
  sampleHref,
  mode,
  jump,
  preferences: p,
  engine,
  onPosition,
  onReveal,
  onFail,
}: ViewProps & { data: Manifest; sampleHref?: string }) {
  const chapters = useMemo(
    () => data.chapters?.filter((c) => c.body) ?? [],
    [data.chapters],
  );
  const pages = data.samplePages;
  const [idx, select] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const count = mode === "sample" ? (pages?.length ?? 0) : chapters.length;
  useEffect(() => {
    select(
      clamp(
        jump.at.chapterId
          ? chapters.findIndex((c) => c.id === jump.at.chapterId)
          : (jump.at.page ?? 1) - 1,
        0,
        Math.max(0, count - 1),
      ),
    );
  }, [jump, chapters, count]);
  useEffect(() => {
    const el = ref.current;
    if (!el || !count) return;
    const change = () => {
      const offset =
        el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
      onPosition(
        mode === "sample"
          ? { page: idx + 1 }
          : { chapterId: chapters[idx].id, offset },
        (100 * (idx + offset)) / count,
        count,
        idx + 1,
      );
    };
    el.scrollTop =
      jump.at.chapterId === chapters[idx]?.id
        ? (jump.at.offset ?? 0) * (el.scrollHeight - el.clientHeight)
        : 0;
    change();
    el.addEventListener("scroll", change);
    engine.current = {
      turn: (d) => select((i) => clamp(i + d, 0, count - 1)),
      search: async (term, signal, publish) => {
        const matches = chapters.flatMap((ch) => {
          const entry = hit(
            new DOMParser().parseFromString(ch.body ?? "", "text/html").body
              .textContent ?? "",
            term,
          );
          return entry
            ? [{ chapterId: ch.id, title: ch.title, excerpt: entry.excerpt }]
            : [];
        });
        publish(matches, matches.length + " matching chapters");
      },
    };
    return () => {
      el.removeEventListener("scroll", change);
      engine.current = null;
    };
  }, [idx, engine, count, chapters, mode, onPosition, jump]);
  const ch = chapters[idx];
  // Signed page images must bypass public image optimization.
  /* eslint-disable @next/next/no-img-element */
  return (
    <article
      ref={ref}
      className={s.text}
      data-theme={p.theme}
      onClick={(e) => {
        if (
          !window.getSelection()?.toString() &&
          !(e.target as HTMLElement).closest("a")
        )
          onReveal();
      }}
      style={
        {
          fontSize: p.size,
          lineHeight: p.leading,
          paddingInline: p.margin + "%",
          fontFamily: p.font === "sans" ? "var(--font-sans)" : "Georgia,serif",
          "--paragraph": p.spacing + "em",
        } as React.CSSProperties
      }
    >
      {mode === "sample" ? (
        <img
          alt={"Sample page " + pages?.[idx]?.number}
          src={pages?.[idx]?.url}
          onError={() =>
            onFail("The sample link has expired. Reopen this sample.")
          }
        />
      ) : (
        ch && (
          <div>
            <h2>{ch.title}</h2>
            <RichText blocks={[]} html={ch.body} />
          </div>
        )
      )}
      {sampleHref && idx === count - 1 && (
        <div className={s.sampleEnd}>
          <p>End of sample</p>
          <Link href={sampleHref}>View the full book →</Link>
        </div>
      )}
    </article>
  );
}
