type Tone = "good" | "bad" | "waiting";

const statuses: Record<string, [string, Tone]> = {
  paid: ["Paid", "good"],
  completed: ["Paid", "good"],
  active: ["Active", "good"],
  confirmed: ["Confirmed", "good"],
  pending: ["Waiting for payment", "waiting"],
  past_due: ["Payment due", "waiting"],
  waitlist: ["On the waiting list", "waiting"],
  failed: ["Did not go through", "bad"],
  cancelled: ["Cancelled", "bad"],
  expired: ["Ended", "bad"],
  refunded: ["Refunded", "bad"],
};

export function statusOf(status?: string, overrides: Record<string, string> = {}): { label: string; tone: Tone } {
  const [label, tone] = statuses[status ?? ""] ?? [(status ?? "").replaceAll("_", " "), "waiting"];
  return { label: overrides[status ?? ""] ?? label, tone };
}

const purposes: Record<string, string> = { book: "Book", podcast: "Podcast episode", subscription: "Membership", donation: "Gift to the ministry", event: "Event ticket" };
export const purposeOf = (purpose?: string) => purposes[purpose ?? ""] ?? "Payment";

export function methodOf(provider?: string, method?: string) {
  const name = method === "card" ? "Card" : method === "mobile_money" ? "Mobile Money" : "";
  return name || (provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : "");
}

export function money(amount: string | number | undefined, currency = "UGX") {
  return new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: currency === "UGX" ? 0 : 2 }).format(Number(amount ?? 0));
}

export const day = (value?: string | null) => (value ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Kampala" }).format(new Date(value)) : "");
