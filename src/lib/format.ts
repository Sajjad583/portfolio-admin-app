import type { JsonObject } from "./types";

export const OWNER_TZ = "Asia/Karachi";

function validTz(tz?: string): string | undefined {
  if (!tz) return undefined;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}

/** "Tue 5 Jan 2027, 11:00" in the given zone. */
export function formatInTz(iso: string | undefined, tz?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: validTz(tz),
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatDate(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** Compact relative time for lists: "3m", "5h", "2d", or a date. */
export function timeAgo(iso: string | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(t));
}

export const TITLE_KEYS = ["name", "title", "q", "role", "label"] as const;

/** A readable title for a content item: first of name/title/q/role/label. */
export function itemTitle(data: JsonObject): string {
  for (const k of TITLE_KEYS) {
    const v = data[k];
    if (typeof v === "string" && v.trim()) return v;
  }
  for (const v of Object.values(data)) {
    if (typeof v === "string" && v.trim()) return v;
  }
  return "Untitled";
}

/** A secondary line for a content item (meta, year, org, value…). */
export function itemSubtitle(data: JsonObject): string {
  const parts: string[] = [];
  for (const k of ["org", "meta", "year", "range", "issued", "date", "value", "kicker", "slug"]) {
    const v = data[k];
    if ((typeof v === "string" || typeof v === "number") && String(v).trim()) parts.push(String(v));
    if (parts.length >= 2) break;
  }
  return parts.join(" · ");
}

export function initials(name?: string, email?: string): string {
  const src = (name || email || "?").trim();
  const words = src.split(/[\s@._-]+/).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "")).toUpperCase();
}
