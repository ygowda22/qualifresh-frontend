"use client";
// Store ordering switch (admin Settings → Cart), read from the server for every visitor.
// ONE shared reader for the whole page: fetched on load, again when the tab becomes visible,
// and every 60 s. While loading, or if the server can't be reached, ordering counts as ON
// (the behaviour before this switch existed).
import { useSyncExternalStore } from "react";

const URL_ = "/backend/api/store-settings";
const REFRESH_MS = 60_000;
/** Same text the server sends with its 503. */
export const ORDERING_PAUSED_MESSAGE = "Ordering is paused right now. Please check back soon.";
export const ORDERING_PAUSED_BANNER = "Ordering is paused for restocking. We'll be back soon.";

let orderingEnabled = true;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let inflight: AbortController | null = null;

function set(v: boolean) {
  if (v === orderingEnabled) return;
  orderingEnabled = v;
  listeners.forEach(l => l());
}

export async function refreshOrderingEnabled(): Promise<void> {
  inflight?.abort();
  const ctl = new AbortController(); inflight = ctl;
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(URL_, { cache: "no-store", signal: ctl.signal });
    if (!r.ok) return set(true);
    const d = await r.json();
    set(d?.orderingEnabled !== false);
  } catch {
    if (inflight === ctl) set(true); // not when a newer request replaced this one
  } finally {
    clearTimeout(t);
    if (inflight === ctl) inflight = null;
  }
}

/** After the admin saved a new value: update every reader on this page at once. */
export function setOrderingEnabledLocal(v: boolean) { inflight?.abort(); inflight = null; set(v); } // a stale read can't undo it

const onVisible = () => { if (document.visibilityState === "visible") refreshOrderingEnabled(); };

function subscribe(l: () => void) {
  listeners.add(l);
  if (listeners.size === 1) {
    try { localStorage.removeItem("qf_cart_enabled"); } catch {} // the old per-browser switch
    refreshOrderingEnabled();
    timer = setInterval(refreshOrderingEnabled, REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisible);
    }
  };
}

/** true = customers can order (also while loading / on error). */
export function useOrderingEnabled(): boolean {
  return useSyncExternalStore(subscribe, () => orderingEnabled, () => true);
}

/** A response from POST /api/orders or /api/whatsapp-order meaning "ordering is paused". */
export function isOrderingPausedResponse(status: number, body: { code?: string } | null | undefined): boolean {
  return status === 503 && body?.code === "ORDERING_PAUSED";
}

/** Slim amber banner shown at the top of customer pages while ordering is paused. */
export const PAUSED_BANNER_STYLE = {
  background: "#fef3c7", color: "#92400e", borderBottom: "1px solid #fde68a",
  fontSize: "13px", fontWeight: 600, textAlign: "center" as const, padding: "7px 12px", lineHeight: 1.35,
};
