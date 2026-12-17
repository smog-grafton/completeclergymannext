"use client";
import { useEffect, useRef } from "react";
import { createBook, type Book } from "@openpageflip/core";
import "@openpageflip/core/styles.css";
import { paint, type SurfaceProps } from "./PdfView";
import { clamp } from "./types";
import s from "./document.module.css";

// Only whole spreads enter or leave the window. The engine always sees a correctly paired first leaf.
export default function Flip({
  size,
  doc,
  ratio,
  file,
  jump,
  onPosition,
  onFail,
  onReveal,
  turnRef,
}: SurfaceProps) {
  const host = useRef<HTMLDivElement>(null);
  const page = useRef(jump.at.page ?? 1);
  const lastJump = useRef(jump.key);
  const move = useRef<(n: number) => void>(() => {});
  const reveal = useRef(onReveal);
  reveal.current = onReveal;
  const cover = file.cover !== false;
  useEffect(() => {
    const root = host.current!;
    const count = doc.numPages;
    const spread = size.w >= 760 && size.w / size.h >= 0.97 && ratio < 1.13;
    const gap = size.w < 640 ? 0 : 14;
    const width = Math.floor(
      Math.min(
        (size.w - 2 * gap) / (spread ? 2 : 1),
        (size.h - gap * 2) * ratio,
      ),
    );
    const height = Math.floor(width / ratio);
    let pendingTurn = 0;
    let book: Book | undefined;
    let first = 0,
      last = 0,
      disposed = false,
      revision = 0,
      busy = false;
    const urls = new Map<number, string>();
    const running = new Set<ReturnType<typeof paint>["task"]>();
    const left = (n: number) =>
      !spread ? n : cover ? (n === 1 ? 1 : n - (n % 2)) : n - ((n + 1) % 2);
    function place(n: number) {
      const front = spread && cover && n === 1;
      const back = spread && n === count && left(n) === count;
      const el = root.firstElementChild as HTMLElement;
      if (el) {
        el.style.translate =
          (front ? -width / 2 : back ? width / 2 : 0) + "px 0";
        el.dataset.open = String(spread && !front && !back);
        el.dataset.page = String(n);
      }
    }
    function report(n: number) {
      page.current = n;
      place(n);
      onPosition(
        { page: n },
        count === 1 ? 100 : (100 * (n - 1)) / (count - 1),
        count,
        n,
      );
    }
    async function render(n: number, id: number) {
      if (urls.has(n)) return;
      const pdf = await doc.getPage(n);
      if (disposed || revision !== id) return;
      const canvas = document.createElement("canvas");
      const v = pdf.getViewport({ scale: 1 });
      const { task } = paint(
        pdf,
        canvas,
        Math.min(width, (height * v.width) / v.height),
        2200000,
      );
      running.add(task);
      try {
        await task.promise;
        const blob = await new Promise<Blob | null>((r) =>
          canvas.toBlob(r, "image/png"),
        );
        if (!blob) throw Error();
        if (!disposed && revision === id)
          urls.set(n, URL.createObjectURL(blob));
      } finally {
        canvas.width = canvas.height = 0;
        running.delete(task);
        pdf.cleanup();
      }
    }
    function release() {
      for (const task of running) task.cancel();
      running.clear();
    }
    async function show(target: number, force = false) {
      const n = clamp(target, 1, count),
        base = left(n);
      if (!force && book && !busy && n >= first && n <= last) {
        book.turnTo(n - first);
        report(n);
        return;
      }
      const id = ++revision;
      busy = true;
      root.dataset.busy = "true";
      release();
      try {
        const begin = Math.max(1, base - (spread ? 4 : 3));
        const start = cover && spread && begin === 2 ? 1 : begin;
        const finish = Math.min(
          count,
          spread ? (cover && base === 1 ? 7 : base + 5) : base + 3,
        );
        const indices = Array.from(
          { length: finish - start + 1 },
          (_, i) => start + i,
        );
        const ordered = [...indices].sort(
          (a, b) => Math.abs(a - n) - Math.abs(b - n),
        );
        const container = document.createElement("div");
        container.className = s.binding;
        container.style.width = width * (spread ? 2 : 1) + "px";
        container.style.height = height + "px";
        const leaves = indices.map((i) => {
          const el = document.createElement("div");
          el.className = s.leaf;
          el.dataset.page = String(i);
          if ((cover && i === 1) || (i === count && left(i) === count && cover))
            el.dataset.density = "hard";
          const img = new Image();
          img.alt = "Page " + i;
          img.draggable = false;
          el.append(img);
          container.append(el);
          return img;
        });
        const prepare = async (i: number) => {
          await render(i, id);
          if (disposed || id !== revision) return;
          const img = leaves[i - start];
          img.src = urls.get(i)!;
          await img.decode();
        };
        const visible = ordered.filter((i) => left(i) === base);
        await Promise.all(visible.map(prepare));
        if (disposed || id !== revision) return;
        book?.destroy();
        root.replaceChildren(container);
        first = start;
        last = finish;
        book = createBook(container, {
          width,
          height,
          layout: spread ? "spread" : "single",
          size: "fixed",
          autoSize: false,
          cover: cover && start === 1 && count > 1,
          startPage: n - first,
          flipDuration: 570,
          shadows: true,
          shadowOpacity: 0.3,
          click: "edges",
          swipe: true,
          drag: true,
          hover: true,
        });
        report(n);
        let landed = 0;
        book.on("flip", (event) => {
          if (disposed || revision !== id) return;
          const next = event.page + first;
          if (landed === next) return;
          landed = next;
          report(next);
          if (
            (next <= first + 1 && first > 1) ||
            (next >= last - (spread ? 2 : 1) && last < count)
          ) {
            requestAnimationFrame(() => {
              if (!disposed && id === revision) void show(next, true);
            });
          }
        });
        for (const [i, url] of urls)
          if (i < first || i > last) {
            URL.revokeObjectURL(url);
            urls.delete(i);
          }
        const others = ordered.filter((i) => !visible.includes(i));
        for (let k = 0; k < others.length; k += 2) {
          if (disposed || revision !== id) return;
          await Promise.all(others.slice(k, k + 2).map(prepare));
          if (k === 0 && id === revision) {
            busy = false;
            root.dataset.busy = "false";
            if (pendingTurn) {
              const d = pendingTurn;
              pendingTurn = 0;
              turnRef.current(d);
            }
          }
        }
        if (id === revision) {
          busy = false;
          root.dataset.busy = "false";
        }
      } catch {
        if (!disposed && id === revision)
          onFail(
            "Page turning is unavailable. You can continue in the PDF reader.",
          );
      }
    }
    move.current = (n) => void show(n);
    turnRef.current = (d) => {
      if (busy) {
        pendingTurn = d;
        return;
      }
      if (!book || !["read", "fold_corner"].includes(book.state)) return;
      void (d > 0 ? book.flipNext() : book.flipPrev()).catch(() =>
        onFail("Please switch to PDF to keep reading."),
      );
    };
    void show(page.current, true);
    return () => {
      disposed = true;
      revision++;
      release();
      book?.destroy();
      root.replaceChildren();
      urls.forEach((url) => URL.revokeObjectURL(url));
      turnRef.current = () => {};
    };
  }, [size, doc, ratio, onPosition, onFail, cover, turnRef]);
  useEffect(() => {
    if (lastJump.current !== jump.key) {
      lastJump.current = jump.key;
      page.current = jump.at.page ?? 1;
      move.current(page.current);
    }
  }, [jump]);
  const tap = useRef({ x: 0, y: 0, page: 1 });
  const fallback = useRef(0);
  useEffect(() => () => clearTimeout(fallback.current), []);
  return (
    <div
      className={s.flip}
      ref={host}
      onPointerDown={(e) => {
        clearTimeout(fallback.current);
        tap.current = { x: e.clientX, y: e.clientY, page: page.current };
      }}
      onPointerUp={(e) => {
        const start = tap.current;
        const dx = e.clientX - start.x;
        if (
          e.pointerType === "touch" &&
          Math.abs(dx) > size.w * 0.28 &&
          Math.abs(dx) > 2 * Math.abs(e.clientY - start.y)
        ) {
          // OpenPageFlip treats a swipe over 250 ms as a drag. A slow gesture
          // can spring back to the original page. Wait for that fold to settle
          // before completing a deliberate swipe, without double-turning.
          fallback.current = window.setTimeout(() => {
            if (page.current === start.page) turnRef.current(dx < 0 ? 1 : -1);
          }, 625);
        }
      }}
      onClick={(e) => {
        if (
          Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > 8
        )
          return;
        const area = (e.target as Element)
          .closest("[data-page]")
          ?.getBoundingClientRect();
        if (
          !area ||
          Math.abs(e.clientX - area.x - area.width / 2) < area.width * 0.24
        )
          reveal.current();
      }}
    />
  );
}
