"use client";
import { useEffect, useRef, useState } from "react";
import {
  BlobReader,
  ZipReader,
  BlobWriter,
  TextWriter,
  type FileEntry,
} from "@zip.js/zip.js";
import DOMPurify from "dompurify";
import {
  hit,
  hrefPoint,
  type Point,
  type ViewProps,
  type LinkEntry,
} from "./types";
import s from "./document.module.css";

function resolve(base: string, value: string) {
  try {
    const url = new URL(value, "https://edition.invalid/" + base);
    if (url.origin !== "https://edition.invalid" || url.search) return "";
    return decodeURIComponent(url.pathname.slice(1) + url.hash);
  } catch {
    return "";
  }
}
type Archive = Map<string, FileEntry>;
const fonts = {
  serif: "Georgia,serif",
  sans: "system-ui,sans-serif",
  publisher: "inherit",
};
const tones = {
  light: ["#fffefa", "#25201d"],
  sepia: ["#f6ebd2", "#402b1e"],
  dark: ["#211f23", "#f8f1e4"],
  publisher: ["#fff", "#111"],
};
const skeleton = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src blob: data:; font-src blob:; base-uri 'none'; form-action 'none'"><style id="publisher"></style><style id="prefs"></style></head><body></body></html>`;
async function read(files: Archive, key: string) {
  const entry = files.get(key);
  if (!entry || entry.uncompressedSize > 8388608)
    throw Error("Missing section");
  return entry.getData(new TextWriter(), { checkSignature: true });
}
async function section(files: Archive, path: string, urls: Set<string>) {
  const xml = await read(files, path);
  const parsed = new DOMParser().parseFromString(xml, "application/xml");
  const root = parsed.querySelector("body") ?? parsed.documentElement;
  const meta =
    parsed.querySelector('meta[name="viewport"]')?.getAttribute("content") ??
    "";
  const width = Number(meta.match(/width\s*=\s*(\d+)/i)?.[1]) || 768;
  const height = Number(meta.match(/height\s*=\s*(\d+)/i)?.[1]) || 1024;
  const sheets = [...parsed.querySelectorAll("style")].map(
    (el) => el.textContent ?? "",
  );
  for (const el of [...parsed.querySelectorAll('link[rel="stylesheet"]')].slice(
    0,
    8,
  )) {
    const key = resolve(path, el.getAttribute("href") ?? "");
    if (files.has(key)) sheets.push(await read(files, key));
  }
  const source =
    root.localName === "svg"
      ? new XMLSerializer().serializeToString(root)
      : root.innerHTML;
  const content = DOMPurify.sanitize(source, {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: [
      "form",
      "input",
      "button",
      "video",
      "audio",
      "source",
      "object",
      "script",
      "iframe",
      "base",
      "link",
      "meta",
      "style",
      "embed",
      "foreignObject",
      "animate",
      "set",
      "use",
    ],
    FORBID_ATTR: [
      "srcset",
      "formaction",
      "ping",
      "target",
      "poster",
      "background",
    ],
  });
  if (!content) throw Error("Invalid section");
  for (const el of content.querySelectorAll("a")) {
    const to = resolve(path, el.getAttribute("href") ?? "");
    el.removeAttribute("href");
    if (to) {
      el.setAttribute("href", "#");
      el.dataset.destination = to;
    }
  }
  for (const el of content.querySelectorAll("img,image")) {
    const key = resolve(
      path,
      el.getAttribute("src") ??
        el.getAttribute("href") ??
        el.getAttribute("xlink:href") ??
        "",
    );
    el.removeAttribute("src");
    el.removeAttribute("href");
    el.removeAttribute("xlink:href");
    const entry = files.get(key);
    const mime = (
      {
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        gif: "image/gif",
        png: "image/png",
        webp: "image/webp",
        avif: "image/avif",
        svg: "image/svg+xml",
      } as Record<string, string>
    )[key.split(".").pop()?.toLowerCase() ?? ""];
    if (!entry || !mime) continue;
    const url = URL.createObjectURL(await entry.getData(new BlobWriter(mime)));
    urls.add(url);
    el.setAttribute(el.localName === "image" ? "href" : "src", url);
  }
  return { content, styles: sheets.join("\n"), width, height };
}
// Anchor a reflowable page to a UTF-16 offset in its spine document, independent of columns and font metrics.
function rangeAt(root: Element, index: number) {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const len = node.textContent?.length ?? 0;
    if (index < len) {
      const range = doc.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      return range;
    }
    index -= len;
    node = walker.nextNode();
  }
}
function firstChar(root: Element, scroll: boolean) {
  let lo = 0,
    hi = root.textContent?.length ?? 0;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const rect = rangeAt(root, mid)?.getBoundingClientRect();
    if (rect && (scroll ? rect.bottom > 2 : rect.left >= -1)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
export default function EpubView({
  file,
  preferences: p,
  onPosition,
  onContents,
  onFail,
  engine,
  jump,
  onReveal,
}: ViewProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, init] = useState(false);
  const [files, open] = useState<Archive>();
  const [sectionIndex, setIndex] = useState(() =>
    Math.max(
      0,
      file.spine!.findIndex((e) => e.href === jump.at.href),
    ),
  );
  const [request, requestLayout] = useState(0);
  const [size, resize] = useState({ w: 0, h: 0 });
  const anchor = useRef<Point>(jump.at);
  const term = useRef(jump.highlight);
  const point = useRef(jump.at);
  const first = useRef(true);
  const toggle = useRef(onReveal);
  toggle.current = onReveal;
  const turn = useRef<(d: number) => void>(() => {});
  const spine = file.spine!;
  const fixed = file.layout === "fixed",
    scroll = !fixed && p.flow === "scroll";
  useEffect(() => {
    const ro = new ResizeObserver(([entry]) =>
      resize({
        w: Math.floor(entry.contentRect.width),
        h: Math.floor(entry.contentRect.height),
      }),
    );
    ro.observe(frame.current!.parentElement!);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const c = new AbortController();
    let reader: ZipReader<Blob> | undefined;
    async function load() {
      const response = await fetch(file.url, {
        signal: AbortSignal.any([c.signal, AbortSignal.timeout(35000)]),
        credentials: "omit",
      });
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (blob.size > 134217728) throw Error();
      reader = new ZipReader(new BlobReader(blob), { useWebWorkers: false });
      const entries = await reader.getEntries();
      const files: Archive = new Map();
      let total = 0;
      for (const e of entries) {
        total += e.uncompressedSize;
        if (
          e.encrypted ||
          total > 402653184 ||
          e.uncompressedSize > 33554432 ||
          entries.length > 10000
        )
          throw Error();
        if (!e.directory) files.set(e.filename, e);
      }
      if (!c.signal.aborted) open(files);
    }
    void load().catch(() => {
      if (!c.signal.aborted)
        onFail(
          "We couldn’t read this EPUB. Reopen the edition or choose another format.",
        );
    });
    return () => {
      c.abort();
      void reader?.close();
    };
  }, [file.url, onFail]);
  useEffect(() => {
    onContents(
      (file.toc ?? spine).map((e) => ({
        title: e.title,
        ...hrefPoint(e.href!),
      })),
    );
    if (!files) return;
    engine.current = {
      turn: (d) => turn.current(d),
      search: async (q, signal, publish) => {
        const found: LinkEntry[] = [];
        for (const [i, e] of spine.entries()) {
          if (signal.aborted) return;
          const doc = new DOMParser().parseFromString(
            await read(files, e.href),
            "application/xml",
          );
          const text = doc.querySelector("body")?.textContent ?? "";
          const match = hit(text, q);
          if (match)
            found.push({
              href: e.href,
              title: e.title,
              character: match.index,
              excerpt: match.excerpt,
            });
          if (match || i % 10 === 0)
            publish(found, `Searching section ${i + 1} of ${spine.length}`);
        }
        publish(found, found.length + " matching sections");
      },
    };
    return () => {
      engine.current = null;
    };
  }, [files, file.toc, spine, engine, onContents]);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    anchor.current = jump.at;
    term.current = jump.highlight;
    setIndex(
      Math.max(
        0,
        spine.findIndex((e) => e.href === jump.at.href),
      ),
    );
    requestLayout((i) => i + 1);
  }, [jump, spine]);
  useEffect(() => {
    const iframe = frame.current;
    if (!iframe || !files || !loaded || !size.w) return;
    const doc = iframe.contentDocument!,
      win = iframe.contentWindow!;
    const urls = new Set<string>();
    const abort = new AbortController();
    const { signal } = abort;
    const { w, h } = size;
    let raf = 0;
    let timer = 0;
    let x = 0,
      y = 0;
    function go(index: number, target: Point = {}) {
      if (index < 0 || index >= spine.length) return;
      anchor.current = { href: spine[index].href, ...target };
      term.current = undefined;
      setIndex(index);
      requestLayout((k) => k + 1);
    }
    async function layout() {
      const start = scroll ? Math.max(0, sectionIndex - 1) : sectionIndex;
      const end = scroll
        ? Math.min(spine.length - 1, sectionIndex + 1)
        : sectionIndex;
      const nodes: HTMLElement[] = [];
      let css = "",
        width = w,
        height = h;
      for (let i = start; i <= end; i++) {
        const data = await section(files!, spine[i].href, urls);
        if (signal.aborted) {
          urls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        const el = doc.createElement("section");
        el.dataset.spine = String(i);
        el.append(data.content);
        nodes.push(el);
        if (i === sectionIndex) {
          css = data.styles;
          if (fixed) {
            width = data.width;
            height = data.height;
          }
        }
      }
      if (signal.aborted) return;
      const columns = !fixed && w >= 920 ? p.columns : 1;
      const margin = fixed
        ? 0
        : Math.floor(Math.max((w * p.margin) / 100, (w - 760 * columns) / 2));
      const gap = 2 * margin;
      const [bg, fg] = tones[p.theme];
      const original = p.theme === "publisher" || fixed;
      const vertical = fixed ? 0 : Math.min(58, Math.round(h * 0.055));
      const sheet = doc.getElementById("prefs")!;
      doc.getElementById("publisher")!.textContent = css;
      sheet.textContent = `
 html{margin:0!important;padding:0!important;background:${bg};color:${fg};overflow:${scroll ? "auto" : "hidden"}!important;overscroll-behavior:contain;scrollbar-width:thin}
 body{margin:0!important;box-sizing:border-box!important;${fixed ? "" : `padding:${vertical}px ${margin}px!important;width:100%!important;max-width:none!important;${scroll ? "" : `height:${height}px!important;column-count:${columns}!important;column-fill:auto!important;column-gap:${gap}px!important;`}`}}
 section[data-spine]{${fixed ? "" : `overflow-wrap:anywhere;break-before:column;max-width:100%;${scroll ? "padding-bottom:2em;" : ""}`}}
 section[data-spine]:first-child{break-before:auto}
 img,svg{max-width:100%;${fixed ? "" : "height:auto;max-height:80vh;object-fit:contain;break-inside:avoid"}}
 ${
   original
     ? ""
     : `
 html,body,body *:not(svg *){color:${fg}!important;background-color:${bg}!important;background-image:none!important;text-shadow:none!important;opacity:1!important;${p.font !== "publisher" ? "font-family:" + fonts[p.font] + "!important;" : ""}}
 body,body :is(section,p,div,li,span,blockquote,pre,strong,em,a){font-size:${p.size}px!important;line-height:${p.leading}!important;letter-spacing:normal!important;white-space:normal!important}
 body p{margin-block:${p.spacing}em!important}
 body :is(h1,h2,h3){line-height:1.22!important;font-size:1.55em!important;break-after:avoid}
 body a{text-decoration:underline!important;text-underline-offset:.18em}
 `
 }
 ::selection{background:#ce9c4880}
 `;
      Object.assign(iframe!.style, {
        width: width + "px",
        height: height + "px",
        transform: fixed ? `scale(${Math.min(w / width, h / height)})` : "none",
      });
      doc.body.replaceChildren(...nodes);
      const root = nodes[sectionIndex - start];
      const pos =
        anchor.current.href === spine[sectionIndex].href
          ? anchor.current
          : point.current;
      const loc = pos.href === spine[sectionIndex].href ? pos : {};
      if (!fixed && !scroll) {
        // The last column can end before the trailing margin. Give it a whole viewport for a precise landing.
        const extent =
          Math.ceil((doc.documentElement.scrollWidth - 1) / width) * width;
        const tail = doc.createElement("div");
        tail.style.cssText =
          "position:absolute;top:0;pointer-events:none;height:1px;width:1px;left:" +
          (extent - 1) +
          "px";
        doc.body.append(tail);
      }
      const max = () => Math.max(0, doc.documentElement.scrollWidth - width);
      const pageWidth = width;
      const report = () => {
        if (signal.aborted) return;
        let index = sectionIndex;
        let el = root;
        if (scroll) {
          // The preceding section may have a trailing margin inside the viewport.
          // Use the reading line below the top inset for both jumps and scroll events.
          el =
            nodes.find(
              (n) => n.getBoundingClientRect().bottom > vertical + 2,
            ) ?? root;
          index = Number(el.dataset.spine);
        }
        const character = fixed ? 0 : firstChar(el, scroll);
        const fraction = character / Math.max(el.textContent?.length ?? 1, 1);
        point.current = { href: spine[index].href, character };
        anchor.current = point.current;
        onPosition(
          point.current,
          (100 * (index + fraction)) / spine.length,
          spine.length,
          index + 1,
        );
        if (index !== sectionIndex) setIndex(index);
      };
      function position() {
        if (signal.aborted) return;
        const range = rangeAt(root, loc.character ?? 0);
        const target = loc.anchor ? doc.getElementById(loc.anchor) : null;
        const rect = (target ?? range ?? root).getBoundingClientRect();
        if (scroll)
          win.scrollTo(
            0,
            Math.max(
              0,
              win.scrollY + rect.top - (loc.character ? 0 : vertical),
            ),
          );
        else if (!fixed)
          win.scrollTo(
            loc.character === Number.MAX_SAFE_INTEGER
              ? max()
              : Math.floor((win.scrollX + rect.left + 1) / pageWidth) *
                  pageWidth,
            0,
          );
        if (term.current && range) {
          const selection = win.getSelection();
          selection?.removeAllRanges();
          const end = rangeAt(
            root,
            (loc.character ?? 0) + term.current.length - 1,
          );
          if (end) {
            range.setEnd(end.endContainer, end.endOffset);
            selection?.addRange(range);
          }
        }
        report();
      }
      await Promise.all(
        [...doc.images].map((img) => img.decode().catch(() => {})),
      );
      if (signal.aborted) return;
      position();
      turn.current = (d) => {
        if (scroll) {
          win.scrollBy({
            top: d * h * 0.85,
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "instant"
              : "smooth",
          });
          return;
        }
        const next = win.scrollX + d * pageWidth;
        if (!fixed && next >= 0 && next <= max() + 3) {
          win.scrollTo(next, 0);
          report();
        } else
          go(
            sectionIndex + d,
            d < 0 ? { character: Number.MAX_SAFE_INTEGER } : {},
          );
      };
      win.addEventListener(
        "scroll",
        () => {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(report);
        },
        { signal },
      );
      win.addEventListener(
        "keydown",
        (e) => {
          if (
            ["ArrowRight", "ArrowLeft", "PageUp", "PageDown"].includes(e.key)
          ) {
            e.preventDefault();
            turn.current(["ArrowRight", "PageDown"].includes(e.key) ? 1 : -1);
          } else if (e.key === "Escape") toggle.current();
        },
        { signal },
      );
      win.addEventListener(
        "click",
        (e) => {
          const link = (e.target as HTMLElement).closest("a");
          if (link) {
            e.preventDefault();
            const at = hrefPoint(link.dataset.destination ?? "");
            go(
              spine.findIndex((el) => el.href === at.href),
              at,
            );
            return;
          }
          if (win.getSelection()?.toString() || timer) return;
          const side = e.clientX / width;
          if (!scroll && (side < 0.18 || side > 0.82))
            turn.current(side < 0.18 ? -1 : 1);
          else toggle.current();
        },
        { signal },
      );
      win.addEventListener(
        "touchstart",
        (e) => {
          x = e.touches[0].clientX;
          y = e.touches[0].clientY;
        },
        { signal, passive: true },
      );
      win.addEventListener(
        "touchend",
        (e) => {
          const dx = e.changedTouches[0].clientX - x;
          if (
            !scroll &&
            Math.abs(dx) > 45 &&
            Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - y)
          ) {
            turn.current(dx < 0 ? 1 : -1);
            timer = window.setTimeout(() => (timer = 0), 350);
          }
        },
        { signal, passive: true },
      );
    }
    void layout().catch(() => {
      if (!signal.aborted)
        onFail("This section of the EPUB could not be displayed.");
    });
    return () => {
      abort.abort();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [
    files,
    size,
    sectionIndex,
    request,
    scroll,
    fixed,
    spine,
    loaded,
    onPosition,
    onFail,
    p,
  ]);
  return (
    <div className={s.epub}>
      <iframe
        title="EPUB reading page"
        ref={frame}
        sandbox="allow-same-origin"
        referrerPolicy="no-referrer"
        srcDoc={skeleton}
        onLoad={() => init(true)}
      />
    </div>
  );
}
