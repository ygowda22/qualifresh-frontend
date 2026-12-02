// Admin order dates (New order form + Edit panel). Pure functions, India time (the delivery config's
// time zone) whatever the device's own time zone. Calendar dates are "YYYY-MM-DD".
// Same rules as the server (src/config/orderDates.ts): order date not in the future and at most
// 12 months back; delivery date not before the order date and at most 1 year from today.
import { todayIn, type DeliveryConfig } from "../lib/deliverySlots";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const toUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const addDays = (iso: string, n: number) => { const d = toUtc(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const isIsoDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toUtc(s).getTime()) && toUtc(s).toISOString().slice(0, 10) === s;
export const weekdayOf = (iso: string) => toUtc(iso).getUTCDay();
export const dmy = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
/** "Saturday, 28-11-2026" */
export const fullDayDate = (iso: string) => `${DAYS[weekdayOf(iso)]}, ${dmy(iso)}`;
/** "Sat, 28-11" */
const shortDayDate = (iso: string) => `${DAYS[weekdayOf(iso)].slice(0, 3)}, ${dmy(iso).slice(0, 5)}`;
export const isDeliveryDay = (iso: string, cfg: DeliveryConfig) => cfg.days.some(d => d.weekday === weekdayOf(iso));

function shiftIso(iso: string, { years = 0, months = 0 }: { years?: number; months?: number }) {
  const d = toUtc(iso), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCFullYear(d.getUTCFullYear() + years, d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}
export const earliestOrderDate = (cfg: DeliveryConfig, now: Date) => shiftIso(todayIn(cfg.timeZone, now), { months: -12 });
export const latestDeliveryDate = (cfg: DeliveryConfig, now: Date) => shiftIso(todayIn(cfg.timeZone, now), { years: 1 });

// ── wall-clock time in the config time zone ↔ an instant ─────────────────────
function zoneParts(d: Date, timeZone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
    .formatToParts(d).map(x => [x.type, x.value]));
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}
/** "2026-11-30T09:15" — what a datetime-local input shows for this instant in the zone. */
export function zonedLocal(d: Date, timeZone: string): string {
  const p = zoneParts(d, timeZone), z = (n: number) => String(n).padStart(2, "0");
  return `${p.y}-${z(p.mo)}-${z(p.d)}T${z(p.h)}:${z(p.mi)}`;
}
/** The instant for a "YYYY-MM-DDTHH:mm" wall-clock time in the zone (null if not a valid value). */
export function zonedLocalToDate(local: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local || "");
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const p = zoneParts(new Date(guess), timeZone);
  const offset = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - guess; // zone − UTC at that moment
  const d = new Date(guess - offset);
  return zonedLocal(d, timeZone) === local ? d : null; // rejects 31-02 etc.
}
/** "Monday, 30-11-2026 · 9:15 AM" in the zone (12-hour, English). */
export function dayDateTime12(d: Date, timeZone: string): string {
  const p = zoneParts(d, timeZone), iso = `${p.y}-${String(p.mo).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
  return `${fullDayDate(iso)} · ${p.h % 12 || 12}:${String(p.mi).padStart(2, "0")} ${p.h < 12 ? "AM" : "PM"}`;
}

// ── rules (same as the server) ────────────────────────────────────────────────
const CLOCK_TOLERANCE_MS = 2 * 60 * 1000;
export function orderedAtError(local: string, cfg: DeliveryConfig, now: Date): string {
  const d = zonedLocalToDate(local, cfg.timeZone);
  if (!d) return "Choose the order date and time.";
  if (d.getTime() > now.getTime() + CLOCK_TOLERANCE_MS) return "The order date can't be in the future.";
  if (todayIn(cfg.timeZone, d) < earliestOrderDate(cfg, now)) return "The order date can be at most 12 months back.";
  return "";
}
export const PICK_DELIVERY_DATE = "Pick a delivery date";
export function deliveryDateError(iso: string, orderDate: string, cfg: DeliveryConfig, now: Date): string {
  if (!isIsoDate(iso)) return PICK_DELIVERY_DATE;
  if (orderDate && iso < orderDate) return `The delivery date can't be before the order date (${dmy(orderDate)}).`;
  if (iso > latestDeliveryDate(cfg, now)) return "The delivery date can be at most 1 year from today.";
  return "";
}

/** Quick picks: the next `count` delivery dates (any configured delivery days) on or after the order
 *  date `from`. If `from` is itself a delivery day it is the first one, labelled "(same day)". */
export function quickPicks(cfg: DeliveryConfig, from: string, count = 2): { date: string; label: string }[] {
  if (!isIsoDate(from) || cfg.days.length === 0) return [];
  const out: { date: string; label: string }[] = [];
  for (let d = from, i = 0; out.length < count && i < 7 * count; d = addDays(d, 1), i++)
    if (isDeliveryDay(d, cfg)) out.push({ date: d, label: d === from ? `${shortDayDate(d)} (same day)` : shortDayDate(d) });
  return out;
}
