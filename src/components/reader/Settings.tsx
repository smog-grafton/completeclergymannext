import { labels, type Mode, type Preferences } from "./types";
import s from "./reader.module.css";
type Props = {
  mode: Mode;
  modes: Mode[];
  preferences: Preferences;
  fixed: boolean;
  download?: string;
  update: (diff: Partial<Preferences>) => void;
  switchTo: (mode: Mode) => void;
};
export function ReadingSettings({
  mode,
  modes,
  preferences: p,
  fixed,
  download,
  update,
  switchTo,
}: Props) {
  function choice(
    name: string,
    key: keyof Preferences,
    options: Record<string, string>,
  ) {
    return (
      <fieldset>
        <legend>{name}</legend>
        <div>
          {Object.entries(options).map(([value, label]) => (
            <button
              key={value}
              aria-pressed={String(p[key]) === value}
              onClick={() =>
                update({
                  [key]: typeof p[key] === "number" ? Number(value) : value,
                })
              }
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  function slider(
    label: string,
    key: keyof Preferences,
    min: number,
    max: number,
    step: number,
  ) {
    return (
      <label>
        {label}
        <output>{p[key]}</output>
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={p[key]}
          onChange={(e) => update({ [key]: +e.target.value })}
        />
      </label>
    );
  }
  return (
    <div className={s.settings}>
      {modes.length > 1 && (
        <fieldset>
          <legend>Read as</legend>
          <div>
            {modes.map((m) => (
              <button
                key={m}
                aria-pressed={m === mode}
                onClick={() => switchTo(m)}
              >
                {labels[m]}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {mode === "pdf" && (
        <>
          {choice("Page layout", "pdfFlow", {
            scroll: "Continuous",
            single: "Single page",
          })}
          <fieldset>
            <legend>Page size</legend>
            <div>
              {(["width", "page"] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={p.fit === v && p.zoom === 1}
                  onClick={() => update({ fit: v, zoom: 1 })}
                >
                  Fit {v}
                </button>
              ))}
            </div>
          </fieldset>
          {slider("Zoom", "zoom", 0.5, 4, 0.25)}
        </>
      )}
      {mode === "flipbook" && (
        <p>
          Drag a corner or tap the edge to turn. Switch to PDF for zoom and text
          selection.
        </p>
      )}
      {mode === "epub" && fixed && (
        <p>
          This edition has a fixed layout. Its original typography and page
          proportions are preserved.
        </p>
      )}
      {((mode === "epub" && !fixed) || mode === "chapters") && (
        <>
          {choice("Paper", "theme", {
            light: "Light",
            sepia: "Sepia",
            dark: "Dark",
            ...(mode === "epub" ? { publisher: "Original" } : {}),
          })}
          {mode === "epub" &&
            choice("Reading direction", "flow", {
              pages: "Paginated",
              scroll: "Scroll",
            })}
          {p.theme !== "publisher" && (
            <>
              {choice("Typeface", "font", {
                serif: "Serif",
                sans: "Sans",
                publisher: "Original",
              })}
              {slider("Text size", "size", 14, 36, 1)}
              {slider("Line spacing", "leading", 1.2, 2.2, 0.05)}
              {slider("Paragraph spacing", "spacing", 0, 2, 0.1)}
              {slider("Margins", "margin", 2, 16, 1)}
            </>
          )}
          {mode === "epub" &&
            p.flow === "pages" &&
            choice("Wide screens", "columns", {
              "1": "One column",
              "2": "Two columns",
            })}
        </>
      )}
      {(mode === "pdf" || mode === "flipbook" || fixed) &&
        choice("Surround", "backdrop", { light: "Warm", dark: "Dark" })}
      {download && <a href={download}>Download PDF</a>}
    </div>
  );
}
