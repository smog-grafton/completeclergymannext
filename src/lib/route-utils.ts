export type RouteSearchParams = Record<string, string | string[] | undefined>;

export function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function dateLabel(value?: string) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric",timeZone:"Africa/Kampala" }).format(new Date(value));
}

/** Event times are typed in local time by the events team, so show them as typed. */
export function eventWhen(startsAt: string, endsAt?: string) {
  const start = new Date(startsAt);
  const end = endsAt ? new Date(endsAt) : undefined;
  const date = (value: Date) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(value);
  const time = (value: Date) => new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" }).format(value).replace(":00", "");
  const timed = start.getUTCHours() + start.getUTCMinutes() > 0;
  const sameDay = !end || date(start) === date(end);
  return {
    date: sameDay ? date(start) : `${date(start)} to ${date(end)}`,
    time: !timed ? "" : sameDay && end && end > start ? `${time(start)} to ${time(end)}` : `From ${time(start)}`,
  };
}

export function languageLabel(value?: string) {
  if (value === "lg") return "Luganda";
  if (value === "sw") return "Swahili";
  return "English";
}

export function durationLabel(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}` : `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}
