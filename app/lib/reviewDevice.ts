// Customer reviews: the guest orders THIS browser placed, so it can be asked to rate them later
// (no login needed). Kept in localStorage "qf_review_orders" as [{ n: order number, t: review token,
// e: expiry ms }], newest first, at most 10; expired entries are dropped. Logged-in orders are not kept
// here (they are matched by the account instead).
//
// SAFETY: every function here catches everything. Storage that is blocked, full or unavailable
// (private mode, cookies off) is silently ignored — remembering an order must never stop, delay or
// change an order. rememberReviewOrder() is called only after an order has succeeded.

const KEY = "qf_review_orders";
const MAX = 10;
const DAYS_30 = 30 * 86400_000;
type Entry = { n: string; t: string; e: number };

function read(): Entry[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    return list.filter((x: Partial<Entry> | null): x is Entry => !!x && typeof x.n === "string" && typeof x.t === "string" && typeof x.e === "number" && x.e > now).slice(0, MAX);
  } catch { return []; }
}

/** After a successful guest order: remember its number + review token. Never throws. */
export function rememberReviewOrder(orderNumber: unknown, token: unknown): void {
  try {
    if (typeof orderNumber !== "string" || typeof token !== "string" || !token) return;
    const list = read().filter(x => x.n !== orderNumber);
    list.unshift({ n: orderNumber, t: token, e: Date.now() + DAYS_30 });
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch { /* storage blocked / full / private mode: ignore */ }
}

/** The remembered orders, for the review prompt. [] on any problem. */
export function deviceReviewOrders(): { orderNumber: string; token: string }[] {
  try { return read().map(x => ({ orderNumber: x.n, token: x.t })); } catch { return []; }
}

/** The token for one remembered order ("" when unknown). */
export function deviceReviewToken(orderNumber: string): string {
  try { return read().find(x => x.n === orderNumber)?.t || ""; } catch { return ""; }
}
