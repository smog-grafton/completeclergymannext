"use client";
import Link from "next/link";
import { AuthLink } from "@/components/account/AuthDialog";
import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Search,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { accountJson, AccountApiError } from "@/lib/accountApi";
import {
  clamp,
  defaults,
  edition,
  hrefPoint,
  labels,
  startMode,
  type Engine,
  type Jump,
  type LinkEntry,
  type Manifest,
  type Mode,
  type Point,
  type Position,
  type Preferences,
  type ViewProps,
} from "./types";
import styles from "./reader.module.css";
import { useAudioPlayback } from "@/components/media/AudioPlaybackProvider";
import { ReadingSettings } from "./Settings";
import { TextView } from "./TextView";
const PdfView = dynamic(() => import("./PdfView"), { ssr: false });
const EpubView = dynamic(() => import("./EpubView"), { ssr: false });
type Props = {
  slug: string;
  requested?: string;
  initialPage?: number;
  initialChapter?: number;
  title?: string;
  article?: boolean;
  sample?: boolean;
};
type Panel = "Contents" | "Search" | "Appearance" | "Bookmarks";
function Button({
  name,
  children,
  action,
  active,
  disabled,
}: {
  name: string;
  children: ReactNode;
  action: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={action}
      disabled={disabled}
      aria-label={name}
      title={name}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}
export function Reader(props: Props) {
  const { article, sample, slug } = props;
  const { pause } = useAudioPlayback();
  useEffect(() => {
    pause();
  }, [pause]);
  const path = (article ? "/articles/" : "/books/") + encodeURIComponent(slug);
  const endpoint = path + (sample ? "/preview" : "/reader");
  const [data, set] = useState<Manifest>();
  const [error, fail] = useState("");
  const [locked, lock] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let mounted = true;
    let timer: number;
    const controller = new AbortController();
    async function open() {
      try {
        const { data } = await accountJson<{ data: Manifest }>(endpoint, {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(20000),
          ]),
        });
        if (!mounted) return;
        if (!data.editions && data.document) {
          data.editions = { pdf: data.document };
          data.capabilities ??= {};
          data.capabilities.modes = data.capabilities.flipbook
            ? ["flipbook", "pdf"]
            : ["pdf"];
        }
        if (!data.capabilities?.modes && data.chapters?.some((c) => c.body)) {
          data.capabilities = { modes: ["chapters"] };
        }
        if (!data.capabilities?.modes?.length)
          throw new Error("No reading edition is available yet.");
        const expires =
          data.editions?.pdf?.expiresAt || data.editions?.epub?.expiresAt;
        if (expires)
          timer = window.setTimeout(
            open,
            Math.max(60000, Date.parse(expires) - Date.now() - 120000),
          );
        set(data);
      } catch (e) {
        if (!mounted) return;
        const denied =
          e instanceof AccountApiError && [401, 403].includes(e.status ?? 0);
        lock(denied);
        fail(
          denied
            ? "Sign in with your purchase or an eligible membership to open this book."
            : sample
              ? "There is no readable sample for this book."
              : "This edition could not be opened. Check your connection or return to the book.",
        );
      }
    }
    void open();
    return () => {
      mounted = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [endpoint, attempt, article, sample]);
  if (!data || error)
    return (
      <div className={styles.notice}>
        <BookOpen />
        <h1>
          {locked
            ? "Access required"
            : error
              ? "Reader unavailable"
              : "Checking access…"}
        </h1>
        {error && (
          <>
            <p role="alert">{error}</p>
            {locked && (
              <AuthLink
                next={path + "/read"}
                onDone={() => {
                  fail("");
                  retry((i) => i + 1);
                }}
                reason="Sign in to open this book."
              >
                Sign in
              </AuthLink>
            )}
            <button
              onClick={() => {
                fail("");
                retry((i) => i + 1);
              }}
            >
              Retry
            </button>
          </>
        )}
        <Link href={path}>Back to {article ? "article" : "book"}</Link>
      </div>
    );
  return <Session {...props} path={path} endpoint={endpoint} data={data} />;
}
function Session({
  slug,
  data,
  path,
  endpoint,
  article,
  sample,
  title,
  requested,
  initialPage,
  initialChapter,
}: Props & { data: Manifest; path: string; endpoint: string }) {
  const modes = data.capabilities.modes!;
  const draft = useRef<Record<string, Position>>({});
  const key = "cc-reader:" + path;
  const [initial] = useState(() => {
    let saved = data.progress ?? {};
    if (!data.canSave && !sample) {
      try {
        saved = JSON.parse(localStorage.getItem(key) ?? "{}");
      } catch {}
    }
    for (const [kind, entry] of Object.entries(saved)) {
      const rev = data.editions?.[kind as Mode]?.revision;
      if (
        (rev && rev === entry.revision) ||
        (!rev &&
          entry.revision === "legacy" &&
          modes.some((m) => edition(m) === kind))
      )
        draft.current[kind] = entry;
    }
    const last = Object.values(draft.current).sort((a, b) =>
      (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
    )[0];
    const mode = startMode(
      modes,
      requested ?? (initialPage ? "pdf" : undefined),
      last?.mode,
      data.capabilities.preferred,
      innerWidth < 760,
      data.editions?.epub?.layout === "fixed",
    )!;
    const chapter = initialChapter
      ? data.chapters?.find((c) => c.number === initialChapter)
      : undefined;
    const chapterTarget =
      chapter &&
      (mode === "chapters"
        ? { chapterId: chapter.id }
        : mode === "epub" && chapter.epubHref
          ? hrefPoint(chapter.epubHref)
          : edition(mode) === "pdf" && chapter.startPage
            ? { page: chapter.startPage }
            : undefined);
    const at =
      chapterTarget ??
      (initialPage && edition(mode) === "pdf"
        ? { page: initialPage }
        : (draft.current[edition(mode)]?.location ?? {}));
    return {
      mode,
      at,
      settings: {
        ...defaults,
        ...(innerWidth >= 760
          ? { fit: "page" as const, pdfFlow: "single" as const }
          : {}),
        ...last?.preferences,
      },
    };
  });
  const [mode, select] = useState(initial.mode);
  const [preferences, prefs] = useState(initial.settings);
  const [jump, setJump] = useState<Jump>({ at: initial.at, key: 0 });
  const [point, track] = useState({
    at: initial.at,
    percentage: 0,
    index: 1,
    count: 0,
  });
  const [toc, contents] = useState<LinkEntry[]>([]);
  const [panel, show] = useState<Panel>();
  const [visible, display] = useState(true);
  const [full, fullState] = useState(false);
  const [fault, fail] = useState("");
  const [reload, retry] = useState(0);
  const [marks, bookmarks] = useState(data.bookmarks ?? []);
  const [note, notify] = useState("");
  const [term, query] = useState("");
  const [hits, results] = useState<LinkEntry[]>([]);
  const [status, report] = useState("");
  const [number, edit] = useState<string>();
  const [turningOff, leave] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const tools = useRef<Engine | null>(null);
  const timeout = useRef(0);
  const pending = useRef<Position | null>(null);
  const debounce = useRef(0);
  const file = data.editions?.[edition(mode)];
  const titleText = data.book?.title ?? title ?? "Book";
  const update = useCallback(
    (diff: Partial<Preferences>) =>
      prefs((previous) => ({ ...previous, ...diff })),
    [],
  );
  const onPosition = useCallback(
    (at: Point, percentage: number, count: number, index: number) => {
      track({ at, percentage: clamp(percentage, 0, 100), count, index });
    },
    [],
  );
  const save = useCallback(() => {
    clearTimeout(debounce.current);
    const entry = pending.current;
    if (!entry) return;
    pending.current = null;
    if (data.canSave) {
      void accountJson(endpoint + "/progress", {
        method: "PUT",
        body: JSON.stringify(entry),
        keepalive: true,
      }).catch(() => {
        notify("Progress could not sync. Check your connection.");
        pending.current ??= entry;
      });
    } else if (!sample) {
      try {
        localStorage.setItem(key, JSON.stringify(draft.current));
        localStorage.setItem("cc-mode:" + slug, entry.mode);
      } catch {}
    }
  }, [data.canSave, endpoint, key, sample, slug]);
  useEffect(() => {
    if (sample || !point.count || fault) return;
    const entry = {
      mode,
      location: point.at,
      percentage: point.percentage,
      revision: file?.revision ?? "legacy",
      preferences,
      updatedAt: new Date().toISOString(),
    };
    draft.current[edition(mode)] = entry;
    pending.current = entry;
    clearTimeout(debounce.current);
    debounce.current = window.setTimeout(save, 900);
  }, [point, preferences, file, mode, save, sample, fault]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) save();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [save]);
  const reveal = useCallback(() => {
    display(true);
    clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => {
      if (
        !ref.current?.querySelector(
          "input:focus,button:focus-visible,a:focus-visible",
        )
      )
        display(false);
    }, 3400);
  }, []);
  const toggle = useCallback(() => {
    if (visible) display(false);
    else reveal();
  }, [visible, reveal]);
  useEffect(() => {
    reveal();
    return () => clearTimeout(timeout.current);
  }, [reveal, mode, panel]);
  useEffect(() => {
    if (note) {
      const id = setTimeout(() => notify(""), 4500);
      return () => clearTimeout(id);
    }
  }, [note]);
  useEffect(() => {
    if (panel) drawer.current?.showModal();
    else drawer.current?.close();
  }, [panel]);
  useEffect(() => {
    if (point.count || fault) return;
    const t = setTimeout(
      () => fail("This edition took too long to load."),
      40000,
    );
    return () => clearTimeout(t);
  }, [point.count, mode, reload, fault]);
  function go(at: Point, highlight?: string) {
    setJump((j) => ({ at, key: j.key + 1, highlight }));
    edit(undefined);
    show(undefined);
    reveal();
  }
  function switchTo(next: Mode, at?: Point, highlight?: string) {
    if (mode === next && !fault) {
      if (at) go(at, highlight);
      return;
    }
    save();
    const ch =
      mode === "chapters"
        ? data.chapters?.find((c) => c.id === point.at.chapterId)
        : mode === "epub"
          ? data.chapters?.find(
              (c) => c.epubHref?.split("#")[0] === point.at.href,
            )
          : data.chapters
              ?.filter(
                (c) =>
                  c.startPage &&
                  c.startPage <= (point.at.page ?? 0) &&
                  (!c.endPage || c.endPage >= (point.at.page ?? 0)),
              )
              .sort((a, b) => b.startPage! - a.startPage!)[0];
    const target =
      at ??
      (edition(mode) === edition(next)
        ? point.at
        : draft.current[edition(next)]?.location) ??
      (next === "epub" && ch?.epubHref
        ? hrefPoint(ch.epubHref)
        : edition(next) === "pdf" && ch?.startPage
          ? { page: ch.startPage }
          : next === "chapters" && ch?.body
            ? { chapterId: ch.id }
            : {});
    select(next);
    track({ at: target, count: 0, index: 1, percentage: 0 });
    go(target, highlight);
    fail("");
    contents([]);
    query("");
    results([]);
    report("");
    if (!sample)
      window.history.replaceState(
        window.history.state,
        "",
        path + "/read?format=" + next,
      );
  }
  const turn = useCallback((direction: number) => {
    if (!drawer.current?.open) {
      tools.current?.turn(direction);
      edit(undefined);
    }
  }, []);
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await ref.current?.requestFullscreen();
    } catch {
      notify("Fullscreen is unavailable in this browser.");
    }
  }
  useEffect(() => {
    const changed = () => fullState(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        panel ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      )
        return;
      if (
        ["ArrowRight", "PageDown", "ArrowLeft", "PageUp"].includes(event.key)
      ) {
        event.preventDefault();
        turn(["ArrowRight", "PageDown"].includes(event.key) ? 1 : -1);
      }
      if (event.key === "Escape" || event.key === "Tab") reveal();
      if (event.key === " " && event.target === document.body) {
        event.preventDefault();
        toggle();
      }
      if (event.key === "f") void fullscreen();
    };
    window.addEventListener("keydown", keyDown);
    return () => window.removeEventListener("keydown", keyDown);
  }, [panel, turn, toggle, reveal]);
  useEffect(() => {
    const engine = tools.current;
    if (panel !== "Search" || !term.trim() || !engine?.search) return;
    const control = new AbortController();
    const t = setTimeout(() => {
      results([]);
      report("Searching…");
      void engine.search!(term.trim(), control.signal, (found, message) => {
        if (!control.signal.aborted) {
          results([...found]);
          report(message);
        }
      }).catch(() => {
        if (!control.signal.aborted)
          report("Search was interrupted. Please try again.");
      });
    }, 320);
    return () => {
      clearTimeout(t);
      control.abort();
    };
  }, [panel, term, mode]);
  const positionLabel =
    (mode === "epub"
      ? "Section "
      : mode === "chapters"
        ? "Chapter "
        : "Page ") + point.index;
  const activeMark = marks.find(
    (m) =>
      edition(mode) === edition(m.mode) &&
      m.location.page === point.at.page &&
      m.location.href === point.at.href &&
      m.location.chapterId === point.at.chapterId &&
      Math.abs((m.location.character ?? 0) - (point.at.character ?? 0)) <= 1 &&
      Math.abs((m.location.offset ?? 0) - (point.at.offset ?? 0)) < 0.002,
  );
  async function mark(id?: number) {
    try {
      if (id) {
        await accountJson(endpoint + "/bookmarks/" + id, { method: "DELETE" });
        bookmarks((old) => old.filter((m) => m.id !== id));
        notify("Bookmark removed");
        return;
      }
      const result = await accountJson<{ data: typeof marks }>(
        endpoint + "/bookmarks",
        {
          method: "POST",
          body: JSON.stringify({
            mode,
            location: point.at,
            percentage: point.percentage,
            revision: file?.revision,
            label: positionLabel,
          }),
        },
      );
      bookmarks(result.data);
      notify("Bookmark saved");
    } catch {
      notify("Could not update this bookmark. Please retry.");
    }
  }
  const view: ViewProps = {
    mode,
    file: file!,
    jump,
    preferences,
    engine: tools,
    onPosition,
    onFail: fail,
    onContents: contents,
    onReveal: toggle,
    update,
  };
  const chapters: LinkEntry[] = (data.chapters ?? []).flatMap((c) => {
    if (mode === "chapters" && c.body)
      return [{ title: c.title, chapterId: c.id } as LinkEntry];
    if (mode === "epub" && c.epubHref)
      return [{ title: c.title, ...hrefPoint(c.epubHref) }];
    if (edition(mode) === "pdf" && c.startPage)
      return [{ title: c.title, page: c.startPage }];
    return [];
  });
  const structure = [
    ...chapters,
    ...toc.filter(
      (l) =>
        !chapters.some((c) =>
          c.page
            ? c.page === l.page
            : c.href === l.href && c.anchor === l.anchor,
        ),
    ),
  ];
  if (edition(mode) === "pdf")
    structure.sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
  function navigate(index: number) {
    index = clamp(Math.round(index) || 1, 1, point.count);
    go(
      mode === "epub"
        ? { href: file?.spine?.[index - 1]?.href }
        : mode === "chapters"
          ? { chapterId: chapters[index - 1]?.chapterId }
          : { page: index },
    );
  }
  const previousFile = useRef({ url: file?.url, mode });
  useEffect(() => {
    const previous = previousFile.current;
    previousFile.current = { url: file?.url, mode };
    if (!file?.url || previous.mode !== mode || previous.url === file.url)
      return;
    const restored = draft.current[edition(mode)]?.location;
    if (restored) setJump((prev) => ({ at: restored, key: prev.key + 1 }));
  }, [file?.url, mode]);
  const pdf = edition(mode) === "pdf";
  const chrome = visible || !!panel || !!fault;
  return (
    <div
      ref={ref}
      className={styles.shell}
      data-backdrop={preferences.backdrop}
      data-chrome={chrome}
      data-leaving={turningOff}
      onPointerMove={(e) => {
        if (
          e.pointerType === "mouse" &&
          (e.clientY < 62 || e.clientY > innerHeight - 80)
        )
          reveal();
      }}
      onFocus={reveal}
    >
      <div className={styles.stage} key={reload} data-mode={mode}>
        {fault ? (
          <div className={styles.notice} role="alert">
            <BookOpen />
            <h2>We couldn’t open this view</h2>
            <p>{fault}</p>
            <button
              onClick={() => {
                fail("");
                retry((n) => n + 1);
                go(point.at);
              }}
            >
              Retry
            </button>
            {modes
              .filter((m) => m !== mode)
              .map((m) => (
                <button key={m} onClick={() => switchTo(m)}>
                  Open {labels[m]}
                </button>
              ))}
          </div>
        ) : pdf ? (
          <PdfView {...view} />
        ) : mode === "epub" ? (
          <EpubView {...view} />
        ) : (
          <TextView
            {...view}
            data={data}
            sampleHref={sample ? path : undefined}
          />
        )}
        {!point.count && !fault ? (
          <div className={styles.loading} role="status">
            Preparing {labels[mode]}…
          </div>
        ) : null}
      </div>
      <div className={styles.top} onPointerEnter={reveal}>
        <Link
          href={path}
          aria-label={article ? "Back to article" : "Back to book"}
          onClick={() => {
            save();
            leave(true);
          }}
        >
          <ArrowLeft />
        </Link>
        <h1>{titleText}</h1>
        <Button name="Contents" action={() => show("Contents")}>
          <List />
        </Button>
        {mode !== "sample" && (
          <Button name="Search book" action={() => show("Search")}>
            <Search />
          </Button>
        )}
        {!sample && !article && (
          <Button name="Bookmarks" action={() => show("Bookmarks")}>
            {activeMark ? <BookmarkCheck /> : <Bookmark />}
          </Button>
        )}
        <Button name="Reading settings" action={() => show("Appearance")}>
          <Settings2 />
        </Button>
        <Button
          name={full ? "Exit fullscreen" : "Fullscreen"}
          action={() => void fullscreen()}
        >
          {full ? <Minimize /> : <Maximize />}
        </Button>
      </div>
      {point.count > 0 && !fault ? (
        <div className={styles.dock} onPointerEnter={reveal}>
          <Button name="Previous page" action={() => turn(-1)}>
            <ChevronLeft />
          </Button>
          <div className={styles.location}>
            <input
              aria-label={mode === "epub" ? "Go to section" : "Go to page"}
              type="text"
              inputMode="numeric"
              value={number ?? point.index}
              onFocus={(e) => e.target.select()}
              onChange={(e) =>
                edit(e.target.value.replace(/\D/g, "").slice(0, 7))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onBlur={() => {
                if (number) navigate(Number(number));
                edit(undefined);
              }}
            />
            <span>/ {point.count}</span>
          </div>
          <input
            className={styles.range}
            aria-label="Reading position"
            type="range"
            min={1}
            max={point.count || 1}
            value={point.index}
            onChange={(e) => navigate(+e.target.value)}
          />
          {mode === "pdf" && (
            <>
              <Button
                name="Zoom out"
                action={() =>
                  update({ zoom: clamp(preferences.zoom - 0.25, 0.5, 4) })
                }
              >
                <Minus />
              </Button>
              <Button
                name="Zoom in"
                action={() =>
                  update({ zoom: clamp(preferences.zoom + 0.25, 0.5, 4) })
                }
              >
                <Plus />
              </Button>
            </>
          )}
          <Button name="Next page" action={() => turn(1)}>
            <ChevronRight />
          </Button>
        </div>
      ) : null}
      {note && (
        <p role="status" className={styles.toast}>
          {note}
        </p>
      )}
      <dialog
        ref={drawer}
        className={styles.drawer}
        aria-label={panel ?? "Reader menu"}
        onCancel={() => show(undefined)}
        onClick={(e) => {
          if (
            e.target === drawer.current &&
            e.clientX < drawer.current.getBoundingClientRect().left
          )
            show(undefined);
        }}
      >
        <div className={styles.drawerTitle}>
          <h2>{panel}</h2>
          <Button name="Close panel" action={() => show(undefined)}>
            <X />
          </Button>
        </div>
        {panel === "Appearance" && (
          <ReadingSettings
            {...{ mode, modes, preferences, update, switchTo }}
            fixed={file?.layout === "fixed"}
            download={file?.downloadUrl}
          />
        )}
        {panel === "Contents" && (
          <>
            <p>{titleText}</p>
            {!structure.length && (
              <p>
                This edition has no chapter headings. Use the position bar to
                move through it.
              </p>
            )}
            {structure.map(({ title, ...at }, i) => (
              <button className={styles.entry} key={i} onClick={() => go(at)}>
                {title}
                <small>{at.page}</small>
              </button>
            ))}
          </>
        )}
        {panel === "Bookmarks" &&
          (!data.canSave ? (
            <AuthLink
              next={path + "/read"}
              onDone={() => window.location.reload()}
              reason="Sign in to save bookmarks and your place."
            >
              Sign in to save bookmarks
            </AuthLink>
          ) : (
            <>
              <button
                className={styles.action}
                disabled={!point.count}
                onClick={() => void mark(activeMark?.id)}
              >
                {activeMark ? "Remove this bookmark" : "Bookmark this position"}
              </button>
              {marks.map((m) => (
                <div key={m.id} className={styles.mark}>
                  <button
                    className={styles.entry}
                    onClick={() =>
                      switchTo(
                        modes.includes(m.mode) ? m.mode : "pdf",
                        m.location,
                      )
                    }
                  >
                    {m.label}
                    <small>
                      {labels[m.mode]} · {Math.round(m.percentage)}%
                    </small>
                  </button>
                  <Button
                    name={"Delete " + m.label}
                    action={() => void mark(m.id)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </>
          ))}
        {panel === "Search" && (
          <>
            <input
              autoFocus
              type="search"
              placeholder="Find a word or phrase"
              aria-label="Find in book"
              maxLength={150}
              value={term}
              onChange={(e) => query(e.target.value)}
            />
            <p role="status">{term ? status : ""}</p>
            {term &&
              hits.map(({ title, excerpt, ...at }, i) => (
                <button
                  key={i}
                  className={styles.hit}
                  onClick={() => switchTo(pdf ? "pdf" : mode, at, term.trim())}
                >
                  <strong>{title}</strong>
                  <span>{excerpt}</span>
                </button>
              ))}
          </>
        )}
      </dialog>
    </div>
  );
}
