"use client";
// Store Info (admin → Store Info → "Delivery & offers"): free delivery from ₹X, delivery charge ₹Y,
// free microgreens from ₹Z — read from the server for every visitor (guest or logged in).
// ONE shared reader for the whole page, like storeSettings.ts: fetched on load, every 60 s, when the
// tab becomes visible or gets focus, after back/forward, when the cart / WhatsApp popup / checkout
// opens, and at once in every tab of this browser after an admin save there. While loading, or if the server can't be reached, the defaults in
// src/config/site.ts are used (never blank, never blocks checkout). The server re-checks every order.
import { useSyncExternalStore } from "react";
import { siteConfig } from "../../src/config/site";

export interface StoreInfo { freeDeliveryFrom: number; deliveryCharge: number; freeMicrogreensFrom: number; }

export const DEFAULT_STORE_INFO: StoreInfo = Object.freeze({
  freeDeliveryFrom: siteConfig.delivery.freeDeliveryAbove,
  deliveryCharge: siteConfig.delivery.deliveryCharge,
  freeMicrogreensFrom: siteConfig.delivery.freeMicrogreensAbove,
});

/** Same text the server sends with its 409 DELIVERY_CHANGED. */
export const DELIVERY_CHANGED_MESSAGE = "The delivery charge has changed. Please check your total.";

const URL_ = "/backend/api/store-info";
const REFRESH_MS = 60_000;

let current: StoreInfo = DEFAULT_STORE_INFO;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let inflight: AbortController | null = null;

const isAmount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

/** A server answer → StoreInfo (any missing / invalid field = its default). */
export function toStoreInfo(d: unknown): StoreInfo {
  const o = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
  return {
    freeDeliveryFrom: isAmount(o.freeDeliveryFrom) ? o.freeDeliveryFrom : DEFAULT_STORE_INFO.freeDeliveryFrom,
    deliveryCharge: isAmount(o.deliveryCharge) ? o.deliveryCharge : DEFAULT_STORE_INFO.deliveryCharge,
    freeMicrogreensFrom: isAmount(o.freeMicrogreensFrom) ? o.freeMicrogreensFrom : DEFAULT_STORE_INFO.freeMicrogreensFrom,
  };
}

function set(v: StoreInfo) {
  if (v.freeDeliveryFrom === current.freeDeliveryFrom && v.deliveryCharge === current.deliveryCharge && v.freeMicrogreensFrom === current.freeMicrogreensFrom) return;
  current = v;
  listeners.forEach(l => l());
}

export async function refreshStoreInfo(): Promise<void> {
  inflight?.abort();
  const ctl = new AbortController(); inflight = ctl;
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(URL_, { cache: "no-store", signal: ctl.signal });
    if (!r.ok) return; // keep what we have (defaults on first load)
    set(toStoreInfo(await r.json()));
  } catch {
    // network error / timeout: keep what we have
  } finally {
    clearTimeout(t);
    if (inflight === ctl) inflight = null;
  }
}

/** After an admin save, or a 409 DELIVERY_CHANGED from the server: update every reader at once. */
export function setStoreInfoLocal(v: unknown) { inflight?.abort(); inflight = null; set(toStoreInfo(v)); }

// Other tabs of the SAME browser (e.g. the admin saves in one tab, the shop is open in another) get
// the new values at once instead of waiting for their next refresh. Older browsers: just the 60 s refresh.
const CHANNEL = "qf-store-info";
let channel: BroadcastChannel | null = null;
/** Admin save: update this tab, and tell this browser's other open tabs to re-read from the server. */
export function announceStoreInfo(v: unknown) {
  setStoreInfoLocal(v);
  try { const c = new BroadcastChannel(CHANNEL); c.postMessage("changed"); c.close(); } catch { /* not supported */ }
}

const onVisible = () => { if (document.visibilityState === "visible") refreshStoreInfo(); };
// back/forward restores a page with its old values (bfcache) → re-read
const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) refreshStoreInfo(); };
const onFocus = () => refreshStoreInfo();

function subscribe(l: () => void) {
  listeners.add(l);
  if (listeners.size === 1) {
    refreshStoreInfo();
    timer = setInterval(refreshStoreInfo, REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onFocus);
    try { channel = new BroadcastChannel(CHANNEL); channel.onmessage = () => refreshStoreInfo(); } catch { channel = null; }
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onFocus);
      try { channel?.close(); } catch {}
      channel = null;
    }
  };
}

/** The current Store Info (the defaults on the server render, while loading and on error). */
export function useStoreInfo(): StoreInfo {
  return useSyncExternalStore(subscribe, () => current, () => DEFAULT_STORE_INFO);
}

/** Delivery charge for a cart subtotal — same rule as the server (free from ₹X; nothing for an empty cart). */
export function deliveryCostFor(subtotal: number, info: StoreInfo): number {
  return subtotal <= 0 || subtotal >= info.freeDeliveryFrom ? 0 : info.deliveryCharge;
}

/** One wording everywhere. */
export const freeDeliveryText = (info: StoreInfo) => `Free delivery from ₹${info.freeDeliveryFrom}`;
export const freeMicrogreensText = (info: StoreInfo) => `Free microgreens from ₹${info.freeMicrogreensFrom}`;

/** A 409 from POST /api/orders or /api/whatsapp-order meaning "the delivery rule changed". */
export function isDeliveryChangedResponse(status: number, body: { code?: string } | null | undefined): boolean {
  return status === 409 && body?.code === "DELIVERY_CHANGED";
}
