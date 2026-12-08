// NEW tag on product cards: ONE rule and ONE look for every product listing (Home, Products,
// My Account wishlist) and the admin Products list.
// The server sets product.newUntil (admin only): the last moment the tag shows — end of the India
// day, 14 days after the admin switched it on. Shows while now ≤ newUntil, and never while the
// product is out of stock (the out-of-stock label/fade stays as it is).
import { useSyncExternalStore } from "react";
import { isOutOfStock } from "./stock";

type TagProduct = { newUntil?: string | null; stock?: number | null };

/** The NEW tag is switched on (date not passed), whatever the stock. */
export function newTagOn(p: { newUntil?: string | null }, now: number = Date.now()): boolean {
  if (!p.newUntil) return false;
  const t = Date.parse(p.newUntil);
  return Number.isFinite(t) && now <= t;
}

/** The NEW tag shows on the card: switched on and in stock. */
export function showNewTag(p: TagProduct, now: number = Date.now()): boolean {
  return newTagOn(p, now) && !isOutOfStock(p);
}

/** "Wednesday, 23-12-2026" — India time, English day name. */
export function newUntilText(iso: string | Date): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric",
  }).formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return `${parts.weekday}, ${parts.day}-${parts.month}-${parts.year}`;
}

/** Last moment for a tag switched on now (preview in the admin form; the server sets the real value). */
export function newUntilPreview(now: Date = new Date()): Date {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(now).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 15) - 330 * 60_000 - 1);
}

/** Gold of the Home hero ("Thai Vegetables"), dark green text. Same size/padding/radius as the Out of Stock label. */
const PILL = { background: "#f0c040", color: "#1a3c2e", fontSize: "10px", padding: "2px 8px", borderRadius: "8px", fontWeight: 700, letterSpacing: "0.4px", boxShadow: "0 1px 3px rgba(0,0,0,.18)" } as const;

const noSubscribe = () => () => {};
/** false on the server and while hydrating, true once the page has loaded in the browser. */
function useLoaded(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/** The NEW pill, top-left on the card image. Decided only after the page has loaded, with the
 *  browser's clock, so the server's HTML never disagrees with the browser's (no hydration mismatch
 *  when the two clocks differ about the end). Draws nothing during server render/hydration. */
export function NewLabel({ product }: { product: TagProduct }) {
  const loaded = useLoaded();
  if (!loaded || !showNewTag(product)) return null;
  return (
    <div data-new-label translate="no" style={{ position: "absolute", top: "8px", left: "8px", ...PILL }}>
      NEW
    </div>
  );
}

/** Small inline marker for the admin Products list; the end date shows on hover. */
export function NewMarker({ newUntil }: { newUntil: string }) {
  return (
    <span data-new-marker translate="no" title={`NEW until ${newUntilText(newUntil)}`}
      style={{ ...PILL, display: "inline-block", marginLeft: "6px", verticalAlign: "middle", cursor: "help", boxShadow: "none" }}>
      NEW
    </span>
  );
}
