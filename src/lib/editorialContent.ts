import sanitizeHtml from "sanitize-html";

const allowedTags = [
  "p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "a",
  "blockquote", "ul", "ol", "li", "hr", "figure", "figcaption", "img",
  "table", "thead", "tbody", "tr", "th", "td", "code", "pre", "cite",
];

/** Frontend defence in depth for canonical, backend-sanitized editorial HTML. */
export function safeRichHtml(value?: string | null): string {
  if (!value) return "";
  const sanitized = sanitizeHtml(value, {
    allowedTags,
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      figure: ["class"],
      table: ["class"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
      code: ["class"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: false,
  });

  // The backend is the canonical repair boundary, but historic API rows can
  // contain a text node such as `&amp;nbsp;`. Decode the serialized entity one
  // level at a time: the browser still receives `&nbsp;` (not raw HTML), so
  // escaped markup remains text rather than becoming executable markup.
  return decodeSerializedEntities(sanitized);
}

/** Decode text entities after HTML has been parsed/sanitized, never before. */
export function decodeEditorialEntities(value: string): string {
  const named: Record<string, string> = {
    nbsp: "\u00a0",
    amp: "&",
    quot: '"',
    apos: "'",
  };

  let decoded = value;
  for (let pass = 0; pass < 2; pass += 1) {
    const next = decoded.replace(/&(#x[0-9a-f]+|#\d+|nbsp|amp|quot|apos);/gi, (entity, token: string) => {
      const lower = token.toLowerCase();
      if (named[lower]) return named[lower];
      const numeric = lower.startsWith("#x") ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(numeric) && numeric > 0 && numeric <= 0x10ffff ? String.fromCodePoint(numeric) : entity;
    });
    if (next === decoded) break;
    decoded = next;
  }
  return decoded;
}

function decodeSerializedEntities(value: string): string {
  let repaired = value;
  for (let pass = 0; pass < 2; pass += 1) {
    const next = repaired.replace(/&amp;(#x[0-9a-f]+|#\d+|nbsp|amp|quot|apos);/gi, "&$1;");
    if (next === repaired) break;
    repaired = next;
  }
  return repaired;
}

export function plainTextFromHtml(value?: string | null): string {
  const text = sanitizeHtml(value ?? "", { allowedTags: [], allowedAttributes: {} });
  return decodeEditorialEntities(text).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}
