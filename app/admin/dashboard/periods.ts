// Sales dashboard: filter presets, India-time dates and number formats (display only — every number
// is computed on the server, GET /api/admin/dashboard).

export const PRESETS = [
  { key: "thisWeek", label: "This week" },
  { key: "lastWeek", label: "Last week" },
  { key: "last30", label: "Last 30 days" },
  { key: "thisMonth", label: "This month" },
  { key: "last90", label: "Last 90 days" },
] as const;
export type PresetKey = typeof PRESETS[number]["key"];

// City filter: "All cities" + the server's city list (backend config/cities.ts, which ends with "Other").
export const ALL_CITIES = { key: "all", label: "All cities" } as const;
export type CityKey = string;
export interface CityOption { key: string; label: string }

export interface DashFilters {
  preset: PresetKey | "custom";
  from: string; // custom only, "YYYY-MM-DD"
  to: string;
  city: CityKey;
  // Click filters (tap a chart bar / slice / row; tap again to remove). Product and category never both.
  product: { id: string; name: string } | null;
  category: { key: string; label: string } | null;
  day: { from: string; to: string } | null; // one bar of the revenue chart: a day, or a week
  status: string | null;
  customer: { key: string; name: string; nameEnglish?: string } | null;
}
export const DEFAULT_FILTERS: DashFilters = { preset: "last30", from: "", to: "", city: "all", product: null, category: null, day: null, status: null, customer: null };

/** Query string for the dashboard routes. */
export function filterQuery(f: DashFilters): string {
  const q = new URLSearchParams();
  if (f.preset === "custom") { q.set("from", f.from); q.set("to", f.to); } else q.set("preset", f.preset);
  q.set("city", f.city);
  if (f.product) q.set("product", f.product.id);
  else if (f.category) q.set("category", f.category.key);
  if (f.day) { q.set("day", f.day.from); if (f.day.to !== f.day.from) q.set("dayTo", f.day.to); }
  if (f.status) q.set("status", f.status);
  if (f.customer) q.set("customer", f.customer.key);
  return q.toString();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Today's date in India ("YYYY-MM-DD"), whatever the device's time zone. */
export function indiaToday(now: Date = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(now).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export const addDays = (iso: string, n: number) => { const d = utc(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** "9 Dec" (+ year when not this year) */
export function dayText(iso: string, thisYear = indiaToday().slice(0, 4)): string {
  if (!iso) return "";
  const d = utc(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${iso.slice(0, 4) !== thisYear ? ` ${iso.slice(0, 4)}` : ""}`;
}
/** "Wednesday, 9 Dec" */
export const weekdayDayText = (iso: string) => (iso ? `${DAYS[utc(iso).getUTCDay()]}, ${dayText(iso)}` : "");
/** "Wed" */
export const shortWeekday = (iso: string) => DAYS[utc(iso).getUTCDay()].slice(0, 3);
/** "23–28 Nov" · "30 Nov – 5 Dec" · "5 Dec" */
export function rangeText(from: string, to: string): string {
  if (!from) return "";
  if (from === to) return dayText(from);
  const a = utc(from), b = utc(to), y = indiaToday().slice(0, 4);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${a.getUTCDate()}–${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}${to.slice(0, 4) !== y ? ` ${to.slice(0, 4)}` : ""}`;
  return `${dayText(from, from.slice(0, 4) === to.slice(0, 4) ? from.slice(0, 4) : y)} – ${dayText(to)}`;
}

/** ₹4,33,897 (whole rupees; paise only below ₹100) */
export function inr(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return "—";
  const whole = Math.abs(n) >= 100 || Number.isInteger(n);
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: whole ? 0 : 2 });
}
/** Axis ticks: 900 · 12K · 4.3L */
export function inrCompact(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(n >= 1000000 ? 0 : 1).replace(/\.0$/, "")}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}K`;
  return `₹${Math.round(n)}`;
}
export const num = (n: number) => n.toLocaleString("en-IN");

/** "updated just now" · "Updated 3 min ago" */
export function agoText(iso: string | null, now: number): string {
  if (!iso) return "";
  const m = Math.floor((now - Date.parse(iso)) / 60000);
  return m < 1 ? "Updated just now" : m < 60 ? `Updated ${m} min ago` : `Updated ${Math.floor(m / 60)} h ago`;
}

// ── Response shapes (GET /api/admin/dashboard …) ──────────────────────────
export interface Range { from: string; to: string; days: number }
export interface Change { value: number; previous: number; changePct: number | null }
export interface ProductRow { id: string; name: string; category: string; quantity: number; weighedKg: number; revenue: number; orders: number; isProduct: boolean; unit: string; qtyText: string; sharePct: number }
export interface CustomerSummary { key: string; name: string; nameEnglish?: string; city: string; oneOff?: boolean } // name = as typed; nameEnglish = admin display
export interface PeriodCustomer extends CustomerSummary { orders: number; revenue: number; isNew: boolean; firstOrder: string | null; ordersEver: number; lastOrder?: string | null }
export interface WinBackRow extends CustomerSummary { orders: number; lastOrder: string; daysSince: number; spent: number; usual: string[]; nudgeText: string | null; nudgeUrl: string | null; orderedToday?: boolean }
export interface PackingRow { id: string; name: string; quantity: number; weighedKg: number; orders: number; isProduct: boolean; unit: string; qtyText: string }
export interface Packing { date: string; label: string; isToday: boolean; orders: number; rows: PackingRow[] }
export interface OrderRowData { id: string; orderNumber: string; date: string; customer: string; customerEnglish?: string; customerKey: string; city: string; status: string; amount: number; items: number; deliveryDay?: string; deliveryDate?: string; deliverySlot?: string }
export interface Side { customers: number; orders: number; revenue: number }
export interface CategoryRow { key: string; label: string; revenue: number }
export interface Insight { kind: string; text: string; productId?: string; productName?: string }
export interface DashData {
  generatedAt: string; today: string; period: Range; previous: Range; cities: CityOption[]; categories: CategoryRow[];
  fewOrders: boolean; insights: Insight[];
  kpis: { revenue: Change; orders: Change; aov: Change; customers: Change & { new: number; previousNew: number }; repeatRate: { value: number | null; previous: number | null; changePts: number | null; returning: number } };
  series: { granularity: "day" | "week"; points: { from: string; to: string; revenue: number; orders: number }[] };
  weekdays: { day: string; orders: number; revenue: number }[]; busiestWeekday: string | null;
  statuses: { status: string; count: number }[];
  products: { byQuantity: ProductRow[]; byRevenue: ProductRow[] };
  customers: PeriodCustomer[]; newVsReturning: { new: Side; returning: Side };
  winBack: WinBackRow[]; winBackTotal: number;
  packing: Packing; recentOrders: OrderRowData[];
  target: { month: string; monthLabel: string; target: number | null; revenue: number; pct: number | null; daysLeft: number; needPerDay: number | null };
}
export interface KpiList { kpi: string; period: Range; kind: "orders" | "customers"; rows: (OrderRowData | PeriodCustomer)[] }
export interface CustomerCardData extends CustomerSummary {
  customerSince: string | null; avgDaysBetweenOrders: number | null; ordersEver: number; spentEver: number; lastOrder: string | null;
  period: { from: string; to: string; orders: number; spent: number; avg: number };
  items: { id: string; name: string; quantity: number; unit: string; qtyText: string; amount: number; times: number }[];
  orders: OrderRowData[]; nudgeUrl: string | null;
  nameCorrection?: { by: string; at: string } | null; // admin's English-name correction
  nameOrderId?: string | null;                         // the order the correction is saved through (null: no mobile)
}
/** The message of a failed fetch, for display. */
export const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message) || fallback;
