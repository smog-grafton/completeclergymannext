"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import { clamp, hit, type LinkEntry, type ViewProps } from "./types";
import dynamic from "next/dynamic";
import s from "./document.module.css";
GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();
const Flip = dynamic(() => import("./Flip"), { ssr: false });
type Doc = PDFDocumentProxy;
export type Size = { w: number; h: number };
type Box = { w: number; h: number; top: number };
type Ready = { doc: Doc; ratio: number };
export type SurfaceProps = ViewProps &
  Ready & { size: Size; turnRef: React.MutableRefObject<(d: number) => void> };
const problem =
  "This PDF could not be displayed. Check the file or try another edition.";
function reason(e: unknown) {
  return e instanceof Error && e.name === "PasswordException"
    ? "This PDF requires a password. Ask the publisher for an unlocked reading copy."
    : problem;
}
async function destination(doc: Doc, value: unknown) {
  const dest =
    typeof value === "string" ? await doc.getDestination(value) : value;
  if (!Array.isArray(dest)) return;
  return (
    1 +
    (typeof dest[0] === "number" ? dest[0] : await doc.getPageIndex(dest[0]))
  );
}
async function outline(doc: Doc, signal: AbortSignal) {
  const tree = await doc.getOutline();
  const links: LinkEntry[] = [];
  async function walk(items: typeof tree) {
    for (const item of items ?? []) {
      if (signal.aborted || links.length >= 1500) return;
      try {
        const page = await destination(doc, item.dest);
        if (page) links.push({ title: item.title, page });
      } catch {}
      if (item.items) await walk(item.items);
    }
  }
  await walk(tree);
  return links;
}
export function paint(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  width: number,
  cap = 4800000,
) {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const density = Math.min(
    window.devicePixelRatio || 1,
    Math.sqrt(cap / (viewport.width * viewport.height)),
    7680 / Math.max(viewport.width, viewport.height),
  );
  canvas.width = Math.ceil(viewport.width * density);
  canvas.height = Math.ceil(viewport.height * density);
  const task = page.render({
    canvas,
    viewport,
    background: "#ffffff",
    transform: [density, 0, 0, density, 0, 0],
  });
  return { task, viewport };
}
export default function PdfView(props: ViewProps) {
  const { file, onFail, onContents, engine, mode } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [ready, set] = useState<Ready>();
  const [size, resize] = useState<Size>({ w: 0, h: 0 });
  const turnRef = useRef<(d: number) => void>(() => {});
  useEffect(() => {
    const holder = ref.current!;
    const ro = new ResizeObserver(([e]) =>
      resize({
        w: Math.floor(e.contentRect.width),
        h: Math.floor(e.contentRect.height),
      }),
    );
    ro.observe(holder);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const task = getDocument({
      url: file.url,
      rangeChunkSize: 131072,
      disableStream: true,
      disableAutoFetch: true,
      enableXfa: false,
    });
    task.onPassword = () => {
      onFail(
        "This edition is locked with a password. Please contact the publisher.",
      );
      void task.destroy();
    };
    void task.promise
      .then(async (doc) => {
        const cover = await doc.getPage(1);
        const v = cover.getViewport({ scale: 1 });
        if (signal.aborted) return;
        set({ doc, ratio: v.width / v.height });
      })
      .catch((e) => {
        if (!signal.aborted) onFail(reason(e));
      });
    return () => {
      controller.abort();
      void task.destroy().catch(() => {});
    };
  }, [file.url, onFail]);
  useEffect(() => {
    if (!ready) return;
    const { doc } = ready;
    const controller = new AbortController();
    if (file.toc?.length) onContents(file.toc);
    else
      void outline(doc, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) onContents(items);
        })
        .catch(() => {});
    engine.current = {
      turn: (d) => turnRef.current(d),
      search: async (term, signal, publish) => {
        const found: LinkEntry[] = [];
        let textFound = false;
        for (let page = 1; page <= doc.numPages; page++) {
          if (signal.aborted) return;
          const p = await doc.getPage(page);
          const contents = await p.getTextContent();
          const text = contents.items
            .map((e) => ("str" in e ? e.str : ""))
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          if (text) textFound = true;
          const match = hit(text, term);
          if (match)
            found.push({ page, title: "Page " + page, excerpt: match.excerpt });
          if (match || page % 12 === 0)
            publish(
              found,
              `${found.length} matching pages · Checked ${page} of ${doc.numPages}`,
            );
          if (found.length >= 200) {
            publish(
              found,
              "Showing the first 200 matching pages. Narrow your search to see more.",
            );
            return;
          }
          if (page % 10 === 0) await new Promise((r) => setTimeout(r, 8));
        }
        publish(
          found,
          textFound
            ? found.length
              ? found.length + " matching pages"
              : "No matching text"
            : "This PDF has no searchable text. It may be a scan.",
        );
      },
    };
    return () => {
      controller.abort();
      engine.current = null;
    };
  }, [ready, engine, onContents, file.toc, mode]);
  const surface =
    ready && size.w && size.h
      ? { ...props, ...ready, size, turnRef }
      : undefined;
  return (
    <div className={s.viewport} ref={ref}>
      {surface ? (
        mode === "flipbook" ? (
          <Flip {...surface} />
        ) : (
          <Standard {...surface} />
        )
      ) : null}
    </div>
  );
}
function Standard({
  size,
  doc,
  preferences: p,
  jump,
  onPosition,
  onFail,
  onReveal,
  turnRef,
  update,
  ratio,
}: SurfaceProps) {
  const view = useRef<HTMLDivElement>(null);
  const count = doc.numPages;
  const active = useRef(clamp(jump.at.page ?? 1, 1, count));
  const offset = useRef(jump.at.offset ?? 0);
  const [render, refresh] = useState(0);
  const [ratios, measure] = useState<Record<number, number>>({});
  const scrolling = p.pdfFlow === "scroll";
  const gutter = size.w < 640 ? 0 : 16;
  const viewport = size.h - 2 * gutter;
  const width = (r: number) =>
    (p.fit === "width"
      ? Math.min(size.w - gutter * 2, 1150)
      : Math.min(size.w - gutter * 2, viewport * r)) * p.zoom;
  const baseHeight = width(ratio) / ratio + 12;
  // Limit the scroll rail to a neighbourhood. Actual heights of visible sheets determine the anchor.
  const first = scrolling ? Math.max(1, active.current - 3) : active.current;
  const last = scrolling ? Math.min(count, active.current + 3) : active.current;
  const rows: Array<Box & { page: number }> = [];
  let top = gutter;
  for (let page = first; page <= last; page++) {
    const r = ratios[page] ?? ratio,
      w = width(r),
      h = w / r;
    rows.push({ page, top, w, h });
    top += h + 12;
  }
  const row = rows[active.current - first];
  const jumpRef = useRef(jump.key);
  const pageAt = useRef(rows);
  pageAt.current = rows;
  const scrollTo = useCallback(
    (page: number, at = 0) => {
      active.current = clamp(page, 1, count);
      offset.current = at;
      refresh((n) => n + 1);
    },
    [count],
  );
  const sized = useCallback(
    (page: number, r: number) =>
      measure((old) => (old[page] === r ? old : { ...old, [page]: r })),
    [],
  );
  const report = useCallback(
    () =>
      onPosition(
        { page: active.current, offset: +offset.current.toFixed(5) },
        (100 * (active.current - 1 + offset.current)) / Math.max(1, count - 1),
        count,
        active.current,
      ),
    [count, onPosition],
  );
  useEffect(() => {
    if (jumpRef.current !== jump.key) {
      jumpRef.current = jump.key;
      scrollTo(jump.at.page ?? 1, jump.at.offset);
    }
  }, [jump, scrollTo]);
  const applying = useRef(false);
  useLayout(() => {
    const el = view.current;
    if (!el || !row) return;
    applying.current = true;
    el.scrollTop = (scrolling ? row.top - gutter : 0) + offset.current * row.h;
    report();
    const id = requestAnimationFrame(() => {
      applying.current = false;
    });
    return () => cancelAnimationFrame(id);
  }, [
    render,
    row.top,
    row.h,
    row.w,
    scrolling,
    gutter,
    report,
    size.h,
    baseHeight,
  ]);
  useEffect(() => {
    turnRef.current = (d) => scrollTo(active.current + d);
  }, [scrollTo, turnRef]);
  const touch = useRef({ distance: 0, zoom: 1, x: 0, y: 0 });
  const distance = (t: React.TouchList) =>
    Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  return (
    <div
      className={s.scroll}
      ref={view}
      data-flow={p.pdfFlow}
      data-current={active.current}
      onScroll={(e) => {
        if (applying.current) return;
        const y = e.currentTarget.scrollTop + gutter;
        const current =
          pageAt.current.findLast((b) => b.top <= y + 3) ?? pageAt.current[0];
        offset.current = clamp((y - current.top) / current.h, 0, 1);
        if (active.current !== current.page) {
          active.current = current.page;
          refresh((n) => n + 1);
        } else report();
      }}
      onTouchStart={(e) => {
        const t = e.touches;
        touch.current = {
          x: t[0].clientX,
          y: t[0].clientY,
          zoom: p.zoom,
          distance: t.length === 2 ? distance(t) : 0,
        };
      }}
      onTouchMove={(e) => {
        const t = e.touches;
        if (t.length === 2 && touch.current.distance)
          update({
            zoom: clamp(
              +(
                (touch.current.zoom * distance(t)) /
                touch.current.distance
              ).toFixed(2),
              0.5,
              4,
            ),
          });
      }}
      onTouchEnd={(e) => {
        if (scrolling || touch.current.distance || p.zoom > 1) return;
        const dx = e.changedTouches[0].clientX - touch.current.x;
        if (
          Math.abs(dx) > 65 &&
          Math.abs(dx) >
            Math.abs(e.changedTouches[0].clientY - touch.current.y) * 1.7
        )
          turnRef.current(dx < 0 ? 1 : -1);
      }}
      onClick={(e) => {
        if (
          window.getSelection()?.toString() ||
          (e.target as HTMLElement).closest("a,button")
        )
          return;
        const x = e.clientX / size.w;
        if (!scrolling && p.zoom <= 1 && (x < 0.16 || x > 0.84))
          turnRef.current(x < 0.16 ? -1 : 1);
        else onReveal();
      }}
    >
      <div
        className={s.rail}
        style={{
          height: scrolling
            ? top + gutter
            : Math.max(size.h, row.h + gutter * 2),
          width: Math.max(size.w, ...rows.map((b) => b.w + gutter * 2)),
        }}
      >
        {rows.map((b) => (
          <Sheet
            key={b.page}
            doc={doc}
            box={b}
            top={scrolling ? b.top : Math.max(gutter, (size.h - b.h) / 2)}
            sized={sized}
            onFail={onFail}
            navigate={scrollTo}
            highlight={jump.at.page === b.page ? jump.highlight : undefined}
          />
        ))}
      </div>
    </div>
  );
}
import { useLayoutEffect as useLayout } from "react";
function Sheet({
  doc,
  box,
  top,
  sized,
  onFail,
  navigate,
  highlight,
}: {
  doc: Doc;
  box: Box & { page: number };
  top: number;
  sized: (page: number, r: number) => void;
  onFail: (v: string) => void;
  navigate: (page: number) => void;
  highlight?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { page, w, h } = box;
  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<PDFPageProxy["render"]> | undefined;
    let text: TextLayer | undefined;
    const sheet = root.current!;
    const canvas = document.createElement("canvas");
    const layer = document.createElement("div");
    layer.className = s.words;
    const links = document.createElement("div");
    links.className = s.links;
    async function draw() {
      const pdf = await doc.getPage(page);
      if (cancelled) return;
      const base = pdf.getViewport({ scale: 1 });
      sized(page, base.width / base.height);
      const rendering = paint(pdf, canvas, w);
      task = rendering.task;
      await task.promise;
      if (cancelled) return;
      const { viewport } = rendering;
      canvas.style.width = viewport.width + "px";
      canvas.style.height = viewport.height + "px";
      sheet.replaceChildren(canvas, layer, links);
      layer.style.setProperty(
        "--total-scale-factor",
        String(viewport.scale * viewport.userUnit),
      );
      const annotations = await pdf.getAnnotations({ intent: "display" });
      if (cancelled) return;
      for (const a of annotations) {
        if (a.subtype !== "Link" || !a.rect) continue;
        const [x, y] = viewport.convertToViewportPoint(a.rect[0], a.rect[1]);
        const [right, bottom] = viewport.convertToViewportPoint(
          a.rect[2],
          a.rect[3],
        );
        const link = document.createElement("a");
        if (a.url && /^https?:\/\//i.test(a.url)) {
          link.href = a.url;
          link.rel = "noopener noreferrer";
          link.target = "_blank";
        } else if (a.dest) {
          link.href = "#";
          link.onclick = (e) => {
            e.preventDefault();
            void destination(doc, a.dest)
              .then((n) => {
                if (n) navigate(n);
              })
              .catch(() => {});
          };
        } else continue;
        link.ariaLabel = a.titleObj?.str || a.url || "Go to linked page";
        Object.assign(link.style, {
          left: Math.min(x, right) + "px",
          top: Math.min(y, bottom) + "px",
          width: Math.abs(right - x) + "px",
          height: Math.abs(bottom - y) + "px",
        });
        links.append(link);
      }
      text = new TextLayer({
        container: layer,
        viewport,
        textContentSource: pdf.streamTextContent(),
      });
      await text.render();
      if (highlight && !cancelled) {
        const match = [...layer.querySelectorAll("span")].find((e) =>
          e.textContent?.toLowerCase().includes(highlight.toLowerCase()),
        );
        if (match) {
          match.dataset.match = "true";
          match.scrollIntoView({ block: "center", inline: "nearest" });
        }
      }
    }
    void draw().catch((e) => {
      if (!cancelled && !sheet.contains(canvas)) onFail(reason(e));
    });
    return () => {
      cancelled = true;
      task?.cancel();
      text?.cancel();
      canvas.width = 0;
      canvas.height = 0;
      sheet.replaceChildren();
    };
  }, [doc, page, w, sized, navigate, onFail, highlight]);
  return (
    <div
      className={s.sheet}
      data-page={page}
      aria-label={"Page " + page}
      style={{ top, width: w, height: h }}
      ref={root}
    />
  );
}
