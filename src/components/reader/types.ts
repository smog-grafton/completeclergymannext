import type { MutableRefObject } from "react";
export type Mode = "pdf" | "flipbook" | "epub" | "chapters" | "sample";
export const labels = {
  pdf: "PDF",
  flipbook: "Flipbook",
  epub: "EPUB",
  chapters: "Chapters",
  sample: "Sample",
};
export const edition = (m: Mode) => (m === "flipbook" ? "pdf" : m);
export type Point = {
  page?: number;
  offset?: number;
  href?: string;
  character?: number;
  anchor?: string;
  chapterId?: number;
};
export type Preferences = {
  theme: "light" | "dark" | "sepia" | "publisher";
  backdrop: "light" | "dark";
  font: "serif" | "sans" | "publisher";
  size: number;
  leading: number;
  margin: number;
  spacing: number;
  flow: "pages" | "scroll";
  columns: number;
  pdfFlow: "single" | "scroll";
  fit: "width" | "page";
  zoom: number;
};
export const defaults: Preferences = {
  theme: "light",
  backdrop: "light",
  font: "serif",
  size: 20,
  leading: 1.65,
  margin: 6,
  spacing: 0.85,
  flow: "pages",
  columns: 1,
  pdfFlow: "scroll",
  fit: "width",
  zoom: 1,
};
export type LinkEntry = Point & { title: string; excerpt?: string };
export type Section = { href: string; title: string };
export type DocumentInfo = {
  url: string;
  revision: string;
  expiresAt?: string;
  pageCount?: number;
  cover?: boolean;
  downloadUrl?: string;
  layout?: "fixed" | "reflowable";
  toc?: LinkEntry[];
  spine?: Section[];
};
export type Chapter = {
  id: number;
  number: number;
  title: string;
  body?: string;
  startPage?: number;
  endPage?: number;
  epubHref?: string;
};
export type Position = {
  mode: Mode;
  location: Point;
  percentage: number;
  preferences: Preferences;
  revision: string;
  updatedAt?: string;
};
export type Mark = Position & { id: number; label: string };
export type Manifest = {
  book?: { id: number; title: string };
  capabilities: {
    modes?: Mode[];
    standard?: boolean;
    flipbook?: boolean;
    preferred?: Mode | "auto";
  };
  editions?: Partial<Record<Mode, DocumentInfo>>;
  document?: DocumentInfo;
  canSave?: boolean;
  chapters?: Chapter[];
  samplePages?: { url: string; number: number }[];
  progress?: Record<string, Position>;
  bookmarks?: Mark[];
};
export type Jump = { at: Point; key: number; highlight?: string };
export type Engine = {
  turn: (direction: number) => void;
  search?: (
    term: string,
    signal: AbortSignal,
    publish: (entries: LinkEntry[], status: string) => void,
  ) => Promise<void>;
};
export type ViewProps = {
  mode: Mode;
  file: DocumentInfo;
  jump: Jump;
  preferences: Preferences;
  engine: MutableRefObject<Engine | null>;
  onPosition: (
    at: Point,
    percent: number,
    count: number,
    index: number,
  ) => void;
  onContents: (toc: LinkEntry[]) => void;
  onFail: (reason: string) => void;
  onReveal: () => void;
  update: (change: Partial<Preferences>) => void;
};
export function startMode(
  modes: Mode[],
  requested: string | undefined,
  last: Mode | undefined,
  preferred: Mode | "auto" | undefined,
  mobile: boolean,
  fixed = false,
) {
  return [
    requested,
    last,
    preferred,
    ...(mobile
      ? [...(!fixed ? ["epub"] : []), "pdf", "epub"]
      : ["flipbook", "pdf", "epub"]),
    ...modes,
  ].find((m) => modes.includes(m as Mode)) as Mode | undefined;
}
export function hrefPoint(link: string): Point {
  const [href, anchor] = link.split("#");
  return anchor ? { href, anchor } : { href };
}
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export function hit(text: string, term: string) {
  const i = text.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
  return i < 0
    ? null
    : {
        index: i,
        excerpt:
          (i > 36 ? "…" : "") +
          text.slice(Math.max(0, i - 36), i + term.length + 66).trim() +
          (i + term.length + 66 < text.length ? "…" : ""),
      };
}
