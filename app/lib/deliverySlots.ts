"use client";
// Delivery slots for the order forms (checkout page, cart-drawer checkout, WhatsApp popup) and the
// English display of stored slots. The days come from the backend (GET /api/delivery-slots — the
// single source of truth); the upcoming DATES are worked out here from today's date in India time,
// whatever the device's time zone. The server re-checks every slot against its own config and clock.
import { useCallback, useEffect, useMemo, useState } from "react";

export interface DeliveryDay { key: string; label: string; weekday: number; window: string }
export interface DeliveryConfig { timeZone: string; days: DeliveryDay[] }
export interface UpcomingSlot { key: string; label: string; window: string; date: string }

/** Built-in default, used only when the config can't be loaded (so customers can always order).
 *  Keep in step with the backend's src/config/delivery.ts. */
export const FALLBACK_DELIVERY_CONFIG: DeliveryConfig = {
  timeZone: "Asia/Kolkata",
  days: [
    { key: "wednesday", label: "Wednesday", weekday: 3, window: "" },
    { key: "saturday",  label: "Saturday",  weekday: 6, window: "" },
  ],
};

const RETRY_DELAYS_MS = [1500, 3000]; // first try + 2 automatic retries (Render can be slow to wake)
const TIMEOUT_MS = 8000;

function validConfig(d: unknown): DeliveryConfig | null {
  const c = d as DeliveryConfig;
  if (!c || typeof c.timeZone !== "string" || !Array.isArray(c.days) || !c.days.length) return null;
  const days = c.days.filter(x => x && typeof x.key === "string" && typeof x.label === "string" && Number.isInteger(x.weekday) && x.weekday >= 0 && x.weekday <= 6)
    .map(x => ({ key: x.key, label: x.label, weekday: x.weekday, window: typeof x.window === "string" ? x.window : "" }));
  return days.length ? { timeZone: c.timeZone, days } : null;
}

/** The delivery config from the server; after 2 retries, the built-in default. Never throws. */
export async function loadDeliveryConfig(): Promise<{ config: DeliveryConfig; fromServer: boolean }> {
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt) await new Promise(r => setTimeout(r, RETRY_DELAYS_MS[attempt - 1]));
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      const r = await fetch("/backend/api/delivery-slots", { cache: "no-store", signal: ctl.signal }).finally(() => clearTimeout(t));
      if (r.ok) { const c = validConfig(await r.json()); if (c) return { config: c, fromServer: true }; }
    } catch { /* retry */ }
  }
  return { config: FALLBACK_DELIVERY_CONFIG, fromServer: false };
}

// ── calendar (dates as "YYYY-MM-DD" in the config time zone) ─────────────────
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(now).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
const toUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);
function addDays(iso: string, n: number) { const d = toUtc(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

/** Next date of EACH delivery day, strictly after today (never today or a past date), sorted by date. */
export function upcomingSlots(cfg: DeliveryConfig, now: Date = new Date()): UpcomingSlot[] {
  const today = todayIn(cfg.timeZone, now), wd = toUtc(today).getUTCDay();
  return cfg.days
    .map(d => ({ key: d.key, label: d.label, window: d.window || "", date: addDays(today, ((d.weekday - wd + 7) % 7) || 7) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Option value: fixed key + date, never the visible text. */
export const slotValue = (s: UpcomingSlot) => `${s.key}|${s.date}`;
export function parseSlotValue(v: string): { deliveryDay: string; deliveryDate: string } | null {
  const [deliveryDay, deliveryDate] = v.split("|");
  return deliveryDay && /^\d{4}-\d{2}-\d{2}$/.test(deliveryDate || "") ? { deliveryDay, deliveryDate } : null;
}
/** "Wednesday, 2 Dec" (+ " (9am–1pm)") — dropdown text. */
export function slotOptionText(s: UpcomingSlot): string {
  const d = toUtc(s.date);
  return `${s.label}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${s.window ? ` (${s.window})` : ""}`;
}
/** Fields sent with an order for the chosen option (deliverySlot = English label, for older servers). */
export function slotPayload(v: string, slots: UpcomingSlot[]) {
  const p = parseSlotValue(v), s = p && slots.find(x => x.key === p.deliveryDay && x.date === p.deliveryDate);
  return s ? { deliveryDay: s.key, deliveryDate: s.date, deliverySlot: s.label } : { deliverySlot: "" };
}
/** English text of a chosen option value: "Wednesday, 2 Dec" or, with the year, "Wednesday, 2 Dec 2026" (+ window). */
export function slotValueText(v: string, slots: UpcomingSlot[], withYear = false): string {
  const p = parseSlotValue(v);
  if (!p) return "";
  const s = slots.find(x => x.key === p.deliveryDay && x.date === p.deliveryDate), d = toUtc(p.deliveryDate);
  const label = s?.label ?? ENGLISH_DAYS[p.deliveryDay] ?? p.deliveryDay;
  return `${label}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ""}${s?.window ? ` (${s.window})` : ""}`;
}
/** Server answers that mean "pick the slot again" (date passed overnight, day no longer offered…). */
export const isSlotError = (code?: string) => code === "DELIVERY_DATE_PASSED" || code === "DELIVERY_DATE_INVALID" || code === "DELIVERY_DAY_INVALID";

/**
 * Upcoming slots for a form. `active` = the form is open: the config is (re)loaded and the dates are
 * recomputed from today's date each time it opens. Until the config arrives (or if it never does),
 * the built-in default is used, so the dropdown is never empty and ordering is never blocked.
 * `recompute()` re-works the dates from the current time (e.g. on focus, or after the server
 * rejects a date that has passed) and reloads the config.
 */
export function useDeliverySlots(active: boolean) {
  const [config, setConfig] = useState<DeliveryConfig>(FALLBACK_DELIVERY_CONFIG);
  const [now, setNow] = useState<number | null>(null); // set on the client only (no server-rendered dates)
  const reload = useCallback(() => {
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) setNow(Date.now()); }); // dates from today right away (default config until loaded)
    loadDeliveryConfig().then(({ config }) => { if (!cancelled) { setConfig(config); setNow(Date.now()); } });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => (active ? reload() : undefined), [active, reload]);
  const slots = useMemo(() => (now === null ? [] : upcomingSlots(config, new Date(now))), [config, now]);
  const refreshDates = useCallback(() => setNow(Date.now()), []);
  return { slots, refreshDates, recompute: reload };
}

// ── English display of stored slots (old orders may hold a browser-translated day name) ──
const TRANSLATED_DAY_NAMES: Record<string, string> = {
  "수요일": "wednesday", "토요일": "saturday",                       // Korean
  "mercredi": "wednesday", "samedi": "saturday",                   // French
  "水曜日": "wednesday", "土曜日": "saturday",                       // Japanese
  "周三": "wednesday", "星期三": "wednesday", "週三": "wednesday",   // Chinese
  "周六": "saturday", "星期六": "saturday", "週六": "saturday",
  "बुधवार": "wednesday", "शनिवार": "saturday",                     // Hindi / Marathi
  "mittwoch": "wednesday", "samstag": "saturday",                  // German
  "miércoles": "wednesday", "miercoles": "wednesday", "sábado": "saturday", "sabado": "saturday", // Spanish / Portuguese
  "mercoledì": "wednesday", "mercoledi": "wednesday", "sabato": "saturday", // Italian
  "quarta-feira": "wednesday", "woensdag": "wednesday", "zaterdag": "saturday",
  "среда": "wednesday", "суббота": "saturday",                     // Russian
};
const ENGLISH_DAYS: Record<string, string> = { sunday: "Sunday", monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday", thursday: "Thursday", friday: "Friday", saturday: "Saturday" };

/** Stored slot text in English: "Mercredi" → "Wednesday", "Saturday  周六" → "Saturday". Unknown text is shown as stored. */
export function englishSlotLabel(slot: unknown): string {
  const raw = String(slot ?? "").trim(), t = raw.toLowerCase();
  if (!t) return "";
  for (const k of Object.keys(ENGLISH_DAYS)) if (t.includes(k)) return ENGLISH_DAYS[k];
  const key = TRANSLATED_DAY_NAMES[t] ?? t.split(/[\s,.;:()/|·-]+/u).map(x => TRANSLATED_DAY_NAMES[x]).find(Boolean);
  return key ? ENGLISH_DAYS[key] : raw;
}
