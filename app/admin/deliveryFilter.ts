// Admin orders: "Ordered" / "Delivery" text (always English, DD-MM-YYYY, India time) and the
// Delivery filter options. Pure functions — no React — so they can be tested on their own.
import { englishSlotLabel, upcomingSlots, todayIn, type DeliveryConfig } from "../lib/deliverySlots";

const TZ = "Asia/Kolkata";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const isIsoDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const toUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dmy = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
function addDays(iso: string, n: number) { const d = toUtc(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

export interface DeliveryOrderLike { createdAt?: string; deliverySlot?: string; deliveryDay?: string; deliveryDate?: string }

/** "29-11-2026 10:54" — when the order was placed, in India time (24h), whatever the device's time zone. */
export function orderedText(createdAt?: string): string {
  const d = createdAt ? new Date(createdAt) : null;
  if (!d || isNaN(d.getTime())) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d).map(x => [x.type, x.value]));
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}`;
}

/** "Wednesday, 02-12-2026"; old orders without a date: the day only ("Wednesday"); none: "". */
export function deliveryText(o: DeliveryOrderLike): string {
  const day = englishSlotLabel(o.deliverySlot);
  if (!isIsoDate(o.deliveryDate)) return day;
  return `${day || DAYS[toUtc(o.deliveryDate).getUTCDay()]}, ${dmy(o.deliveryDate)}`;
}

/** The same, split for the two-line table cells: { day: "Wednesday", date: "02-12-2026" }; old orders: date "". */
export function deliveryParts(o: DeliveryOrderLike): { day: string; date: string } {
  const day = englishSlotLabel(o.deliverySlot);
  if (!isIsoDate(o.deliveryDate)) return { day, date: "" };
  return { day: day || DAYS[toUtc(o.deliveryDate).getUTCDay()], date: dmy(o.deliveryDate) };
}
/** { date: "29-11-2026", time: "10:54 AM" } (India time, 12-hour, AM/PM in English) for the admin list. */
export function orderedParts(createdAt?: string): { date: string; time: string } {
  const [date = "", hhmm = ""] = orderedText(createdAt).split(" ");
  const [h, m] = hhmm.split(":").map(Number);
  if (!hhmm || isNaN(h) || isNaN(m)) return { date, time: "" };
  return { date, time: `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}` };
}

// ── filter ───────────────────────────────────────────────────────────────────
// Values: "all" | "date:YYYY-MM-DD" | "day:<config key>"
export interface DeliveryFilterOption { value: string; label: string }
export interface DeliveryFilterOptions { upcoming: DeliveryFilterOption[]; past: DeliveryFilterOption[]; days: DeliveryFilterOption[] }

/** "Wed, 02-12-2026" */
export const shortDateLabel = (iso: string) => `${DAYS[toUtc(iso).getUTCDay()].slice(0, 3)}, ${dmy(iso)}`;
const plural = (label: string) => (/s$/i.test(label) ? label : `${label}s`);

/**
 * Upcoming = today (India time) and every later date that has orders, plus the next date of each
 * configured delivery day. Past = the 14 days before today that have orders (newest first).
 * Days = "All Wednesdays" / "All Saturdays" from the config. `keep` = the currently selected value,
 * kept in the list even if it no longer qualifies (e.g. a date that just became 15 days old).
 */
export function deliveryFilterOptions(orders: DeliveryOrderLike[], cfg: DeliveryConfig, now: Date, keep = "all"): DeliveryFilterOptions {
  const today = todayIn(cfg.timeZone, now), from = addDays(today, -14);
  const up = new Set(upcomingSlots(cfg, now).map(s => s.date)), past = new Set<string>();
  for (const o of orders) {
    if (!isIsoDate(o.deliveryDate)) continue;
    if (o.deliveryDate >= today) up.add(o.deliveryDate); else if (o.deliveryDate >= from) past.add(o.deliveryDate);
  }
  const k = keep.startsWith("date:") ? keep.slice(5) : "";
  if (isIsoDate(k) && !up.has(k) && !past.has(k)) (k >= today ? up : past).add(k);
  const opt = (d: string) => ({ value: `date:${d}`, label: shortDateLabel(d) });
  return {
    upcoming: [...up].sort().map(opt),
    past: [...past].sort().reverse().map(opt),
    days: cfg.days.map(d => ({ value: `day:${d.key}`, label: `All ${plural(d.label)}` })),
  };
}

/** Does the order match the Delivery filter? Old orders (day text only, maybe translated) match by day. */
export function matchesDelivery(o: DeliveryOrderLike, filter: string, cfg: DeliveryConfig): boolean {
  if (!filter || filter === "all") return true;
  if (filter.startsWith("date:")) return o.deliveryDate === filter.slice(5);
  if (filter.startsWith("day:")) {
    const key = filter.slice(4);
    if (o.deliveryDay) return o.deliveryDay === key;
    const day = cfg.days.find(d => d.key === key);
    const label = englishSlotLabel(o.deliverySlot);
    return !!day && !!label && label.toLowerCase() === day.label.toLowerCase();
  }
  return true;
}
