"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccountApiError, accountJson } from "@/lib/accountApi";

type ReaderState = "authorizing" | "loading-document" | "ready" | "locked" | "error";
type ReaderMode = "standard" | "flipbook";

type ReaderChapter = { id?: number; number: number; title: string; startPage?: number | null; endPage?: number | null };
type ReaderManifest = {
  data?: {
    document?: { url: string; pageCount?: number | null; downloadUrl?: string | null; expiresAt?: string } | null;
    capabilities?: { standard?: boolean; flipbook?: boolean; download?: boolean };
    chapters?: ReaderChapter[];
  };
};

type PdfViewport = { width: number; height: number };
type PdfPage = {
  getViewport: (options: { scale: number }) => PdfViewport;
  render: (options: { canvasContext: CanvasRenderingContext2D; viewport: PdfViewport; transform?: number[] }) => { promise: Promise<void>; cancel?: () => void };
};
type PdfDocument = { numPages: number; getPage: (page: number) => Promise<PdfPage>; destroy?: () => Promise<void> | void };
type PageFlipInstance = { flipNext: () => void; flipPrev: () => void; turnToPage: (page: number) => void; destroy: () => void };

interface Props {
  endpoint: string;
  title: string;
  initialPage?: number;
  initialMode?: ReaderMode;
  chapters?: ReaderChapter[];
  purchaseHref?: string;
}

const panelStyle = { background: "#161616", borderRadius: 14, color: "#f7f6f2", padding: "clamp(16px, 3vw, 32px)" } as const;

export function PdfReader({ endpoint, title, initialPage = 1, initialMode = "standard", chapters = [], purchaseHref }: Props) {
  const [state, setState] = useState<ReaderState>("authorizing");
  const [message, setMessage] = useState("");
  const [documentUrl, setDocumentUrl] = useState<string>();
  const [downloadUrl, setDownloadUrl] = useState<string | null>();
  const [pageCount, setPageCount] = useState(0);
  const [document, setDocument] = useState<PdfDocument>();
  const [mode, setMode] = useState<ReaderMode>(initialMode);
  const [flipbookEnabled, setFlipbookEnabled] = useState(false);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [zoom, setZoom] = useState(1.15);
  const [retry, setRetry] = useState(0);
  const [toc, setToc] = useState<ReaderChapter[]>(chapters);
  const readerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;
    setState("authorizing");
    setMessage("");
    setDocument(undefined);

    async function authorize() {
      try {
        const payload = await accountJson<ReaderManifest>(endpoint);
        const readerDocument = payload.data?.document;
        if (!readerDocument?.url) throw new Error("This PDF edition is not available yet.");
        if (cancelled) return;
        setDocumentUrl(readerDocument.url);
        setDownloadUrl(readerDocument.downloadUrl ?? null);
        setPageCount(readerDocument.pageCount ?? 0);
        setFlipbookEnabled(Boolean(payload.data?.capabilities?.flipbook));
        setToc(payload.data?.chapters?.filter((chapter) => Boolean(chapter.startPage)) ?? chapters);
        setState("loading-document");
      } catch (reason) {
        if (cancelled) return;
        const error = reason instanceof Error ? reason : new Error("The reader could not be opened.");
        setMessage(error.message);
        setState(reason instanceof AccountApiError && (reason.status === 401 || reason.status === 403) ? "locked" : "error");
      }
    }

    void authorize();
    return () => { cancelled = true; };
  }, [chapters, endpoint, retry]);

  useEffect(() => {
    if (!documentUrl || state !== "loading-document") return;
    let cancelled = false;
    let loaded: PdfDocument | undefined;

    async function load() {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        const task = pdfjs.getDocument({ url: documentUrl, rangeChunkSize: 65536 });
        loaded = await task.promise as unknown as PdfDocument;
        if (cancelled) {
          await loaded.destroy?.();
          return;
        }
        setDocument(loaded);
        setPageCount(loaded.numPages);
        setPage((current) => Math.min(Math.max(1, current), loaded!.numPages));
        setState("ready");
      } catch (reason) {
        if (cancelled) return;
        setMessage(reason instanceof Error ? reason.message : "The PDF could not be loaded. Check your connection and try again.");
        setState("error");
      }
    }

    void load();
    return () => {
      cancelled = true;
      void loaded?.destroy?.();
    };
  }, [documentUrl, state]);

  const goToPage = useCallback((next: number) => setPage(Math.min(Math.max(1, next), pageCount || next)), [pageCount]);
  const fullscreen = useCallback(() => {
    const element = readerRef.current;
    if (!element) return;
    if (window.document.fullscreenElement) void window.document.exitFullscreen();
    else void element.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement | null)?.matches("input, select, textarea, button")) return;
      if (event.key === "ArrowLeft") goToPage(page - 1);
      if (event.key === "ArrowRight") goToPage(page + 1);
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [goToPage, page]);

  if (state === "authorizing") return <ReaderNotice title={title} eyebrow="Opening reader" message="Checking your access to this edition…" busy />;
  if (state === "loading-document") return <ReaderNotice title={title} eyebrow="Loading PDF" message="Preparing the first page…" busy />;
  if (state === "locked") return <ReaderNotice title={title} eyebrow="Reader locked" message={message} locked purchaseHref={purchaseHref} />;
  if (state === "error" || !document) return <ReaderNotice title={title} eyebrow="Reader unavailable" message={message || "The PDF reader could not be opened."} retry={() => setRetry((value) => value + 1)} />;

  return <section ref={readerRef} aria-label={`PDF reader for ${title}`} style={panelStyle}>
    <header style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", marginBottom: 18 }}>
      <div><p className="eyebrow" style={{ color: "#f1b843", marginBottom: 6 }}>{mode === "flipbook" ? "Flipbook reader" : "PDF reader"}</p><h1 style={{ color: "inherit", fontSize: "clamp(1.35rem, 3vw, 2rem)", margin: 0 }}>{title}</h1></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button className="button--secondary" type="button" onClick={() => setMode("standard")} aria-pressed={mode === "standard"}>Page reader</button>
        {flipbookEnabled ? <button className="button--secondary" type="button" onClick={() => setMode("flipbook")} aria-pressed={mode === "flipbook"}>Flipbook</button> : null}
        <button className="button--secondary" type="button" onClick={() => setZoom((value) => Math.max(.8, value - .1))}>A−</button>
        <button className="button--secondary" type="button" onClick={() => setZoom((value) => Math.min(1.8, value + .1))}>A+</button>
        <button className="button--secondary" type="button" onClick={fullscreen}>Fullscreen</button>
        {downloadUrl ? <a className="button--secondary" href={downloadUrl}>Download PDF</a> : null}
      </div>
    </header>
    <div style={{ display: "grid", gap: 18, gridTemplateColumns: toc.length ? "minmax(0, 1fr) minmax(180px, 250px)" : "minmax(0, 1fr)" }}>
      <div style={{ minWidth: 0 }}>
        {mode === "flipbook" && flipbookEnabled ? <PdfFlipbook document={document} pageCount={pageCount} page={page} onPageChange={goToPage} zoom={zoom} /> : <StandardPdfPage document={document} page={page} zoom={zoom} title={title} />}
        <ReaderControls page={page} pageCount={pageCount} onPageChange={goToPage} />
      </div>
      {toc.length ? <nav aria-label="Book table of contents" style={{ alignSelf: "start", background: "rgba(255,255,255,.06)", borderRadius: 10, maxHeight: "65vh", overflowY: "auto", padding: 14 }}><p className="eyebrow" style={{ color: "#f1b843", marginTop: 0 }}>Contents</p>{toc.map((chapter) => <button key={`${chapter.number}-${chapter.title}`} type="button" onClick={() => goToPage(chapter.startPage ?? 1)} style={{ background: "transparent", border: 0, color: "inherit", cursor: "pointer", display: "block", padding: "9px 0", textAlign: "left", width: "100%" }}> <strong>{chapter.number}. {chapter.title}</strong>{chapter.startPage ? <small style={{ display: "block", opacity: .7 }}>Page {chapter.startPage}</small> : null}</button>)}</nav> : null}
    </div>
  </section>;
}

function ReaderNotice({ title, eyebrow, message, busy = false, locked = false, retry, purchaseHref }: { title: string; eyebrow: string; message: string; busy?: boolean; locked?: boolean; retry?: () => void; purchaseHref?: string }) {
  return <section className="surface-panel" aria-busy={busy || undefined}><p className="eyebrow">{eyebrow}</p><h1 style={{ marginTop: 0 }}>{title}</h1><p>{message}</p><div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>{retry ? <button className="button" type="button" onClick={retry}>Try again</button> : null}{locked ? <><Link className="button" href={`/login?next=${encodeURIComponent(typeof window === "undefined" ? "/" : window.location.pathname)}`}>Sign in</Link>{purchaseHref ? <Link className="button--secondary" href={purchaseHref}>Purchase access</Link> : null}</> : null}</div></section>;
}

function ReaderControls({ page, pageCount, onPageChange }: { page: number; pageCount: number; onPageChange: (page: number) => void }) {
  return <footer style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", marginTop: 16 }}><button className="button--secondary" type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>← Previous</button><label className="field-label" style={{ color: "inherit", margin: 0 }}>Page <input className="field" type="number" min={1} max={pageCount} value={page} onChange={(event) => onPageChange(Number(event.target.value) || 1)} style={{ display: "inline-block", marginLeft: 6, width: 76 }} /> <span style={{ opacity: .75 }}>of {pageCount}</span></label><button className="button--secondary" type="button" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>Next →</button></footer>;
}

function StandardPdfPage({ document, page, zoom, title }: { document: PdfDocument; page: number; zoom: number; title: string }) {
  return <div style={{ alignItems: "center", background: "#0d0d0d", display: "grid", minHeight: "min(68vh, 900px)", overflow: "auto", padding: "clamp(8px, 2vw, 24px)", placeItems: "center" }}><PdfPageCanvas document={document} page={page} zoom={zoom} label={`${title}, page ${page}`} /></div>;
}

function PdfFlipbook({ document, pageCount, page, onPageChange, zoom }: { document: PdfDocument; pageCount: number; page: number; onPageChange: (page: number) => void; zoom: number }) {
  const holderRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlipInstance | null>(null);
  const [failed, setFailed] = useState(false);
  const activePages = useMemo(() => new Set(Array.from({ length: 5 }, (_, index) => page - 2 + index).filter((entry) => entry >= 1 && entry <= pageCount)), [page, pageCount]);

  useEffect(() => {
    let disposed = false;
    async function create() {
      try {
        const holder = holderRef.current;
        if (!holder) return;
        const { PageFlip } = await import("page-flip");
        if (disposed) return;
        const instance = new PageFlip(holder, { width: 560, height: 780, size: "stretch", minWidth: 280, maxWidth: 1440, minHeight: 360, maxHeight: 960, showCover: true, usePortrait: true, mobileScrollSupport: true, maxShadowOpacity: .34, flippingTime: 620 });
        instance.loadFromHTML(Array.from(holder.querySelectorAll<HTMLElement>("[data-pdf-flip-page]")));
        instance.on("flip", (event) => onPageChange(event.data + 1));
        flipRef.current = instance;
      } catch {
        setFailed(true);
      }
    }
    void create();
    return () => { disposed = true; flipRef.current?.destroy(); flipRef.current = null; };
  }, [onPageChange, pageCount]);

  useEffect(() => { flipRef.current?.turnToPage(page - 1); }, [page]);
  if (failed) return <p role="alert">The page-turn view is unavailable in this browser. Switch to Page reader to continue reading.</p>;

  return <div style={{ background: "#0d0d0d", minHeight: "min(68vh, 900px)", overflow: "hidden", padding: "clamp(8px, 2vw, 24px)" }}><div ref={holderRef} style={{ height: "min(66vh, 880px)", margin: "0 auto", width: "100%" }}>{Array.from({ length: pageCount }, (_, index) => { const number = index + 1; return <div data-pdf-flip-page="true" key={number} style={{ alignItems: "center", background: "#fff", display: "flex", height: "100%", justifyContent: "center", overflow: "hidden", width: "100%" }}>{activePages.has(number) ? <PdfPageCanvas document={document} page={number} zoom={zoom} label={`Page ${number}`} /> : <span style={{ color: "#555" }}>Page {number}</span>}</div>; })}</div><div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 12 }}><button className="button--secondary" type="button" onClick={() => flipRef.current?.flipPrev()}>← Turn back</button><button className="button--secondary" type="button" onClick={() => flipRef.current?.flipNext()}>Turn page →</button></div></div>;
}

function PdfPageCanvas({ document, page, zoom, label }: { document: PdfDocument; page: number; zoom: number; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let task: { promise: Promise<void>; cancel?: () => void } | undefined;
    async function render() {
      try {
        setError("");
        const pdfPage = await document.getPage(page);
        if (cancelled || !canvasRef.current) return;
        const viewport = pdfPage.getViewport({ scale: Math.max(.8, zoom) });
        const density = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width * density);
        canvas.height = Math.floor(viewport.height * density);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas rendering is not supported in this browser.");
        task = pdfPage.render({ canvasContext: context, viewport, transform: density === 1 ? undefined : [density, 0, 0, density, 0, 0] });
        await task.promise;
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "This page could not be rendered.");
      }
    }
    void render();
    return () => { cancelled = true; task?.cancel?.(); };
  }, [document, page, zoom]);

  if (error) return <p role="alert" style={{ color: "#b91c1c", padding: 20 }}>{error}</p>;
  return <canvas ref={canvasRef} aria-label={label} role="img" style={{ background: "white", boxShadow: "0 10px 30px rgba(0,0,0,.45)", maxWidth: "100%" }} />;
}
