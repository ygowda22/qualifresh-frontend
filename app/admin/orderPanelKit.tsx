"use client";
// Shared by the admin Edit order panel and the New order panel: panel chrome (open/close, back
// button, Escape, focus trap, no background scroll, keyboard-safe footer), styles, quantity/weight
// rules, the live totals preview and the product search. Moved here unchanged from OrderEditPanel.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cldImg } from "../lib/img";
import { DEFAULT_STORE_INFO, type StoreInfo } from "../lib/storeInfo";
import { DIALOG_CSS } from "./AdminDialog";

export const MAX_QTY = 999;

export const rupees = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** Live preview only (the server's numbers are final): price × weight when weighed, else price × qty.
 *  rule: the current Store Info (useStoreInfo); waived: Edit order "Waive delivery charge". */
export function totalsOf(lines: { qty: number; price: number; weight?: number | null }[], rule: Pick<StoreInfo, "freeDeliveryFrom" | "deliveryCharge"> = DEFAULT_STORE_INFO, waived = false) {
  const sub = lines.reduce((s, l) => s + (typeof l.weight === "number" ? Math.round(l.price * 100 * l.weight) : Math.round(l.price * 100) * l.qty), 0);
  const del = waived || sub === 0 || sub >= rule.freeDeliveryFrom * 100 ? 0 : rule.deliveryCharge * 100;
  return { subtotal: sub / 100, deliveryCharge: del / 100, total: (sub + del) / 100 };
}

/** Rule of orders placed before each order stored its own rule: free from ₹600, else ₹50 (= server LEGACY_DELIVERY_RULE). */
export const LEGACY_DELIVERY_RULE = { freeDeliveryFrom: 600, deliveryCharge: 50 } as const;

/** Edit order: the delivery rule for an EXISTING order — same as the server (config/pricing.ts
 *  orderDeliveryRule): ALWAYS the rule stored on the order when it was placed, never the current
 *  Store Info; orders without a stored rule use 600 / 50. */
export function editRuleOf(order: { ruleFreeDeliveryFrom?: number; ruleDeliveryCharge?: number }): Pick<StoreInfo, "freeDeliveryFrom" | "deliveryCharge"> {
  const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
  return ok(order.ruleFreeDeliveryFrom) && ok(order.ruleDeliveryCharge)
    ? { freeDeliveryFrom: order.ruleFreeDeliveryFrom, deliveryCharge: order.ruleDeliveryCharge }
    : { ...LEGACY_DELIVERY_RULE };
}

export function qtyError(v: string) {
  if (!/^\d+$/.test(v.trim())) return "Whole number, 1–999";
  const n = Number(v); return n < 1 || n > MAX_QTY ? "Whole number, 1–999" : "";
}
export function weightError(v: string) {
  const t = v.trim();
  if (!t) return "";
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return "0.05–50 kg, up to 2 decimals";
  const n = Number(t); return n < 0.05 || n > 50 ? "0.05–50 kg, up to 2 decimals" : "";
}

export interface CatalogueProduct { _id: string; name: string; slug: string; price: number; imageUrl?: string; quantityLabel?: string; unit?: string; priceUnit?: string; stock?: number; isActive?: boolean; }

// Frame (backdrop, wide centred popup, header, scrolling body, fixed footer, full-screen on phones) =
// the shared admin popup: DIALOG_CSS + the adm-* classes. Below: only the form inside.
export const ORDER_PANEL_CSS = DIALOG_CSS + `
        .oe-line{display:grid;grid-template-columns:44px minmax(0,1fr);gap:10px;padding:12px 0;border-bottom:1px solid #f1f5f9}
        .oe-ctrls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px}
        .oe-input{padding:7px 10px;border-radius:8px;border:1.5px solid #e5e7eb;font-size:13px;background:#fff;color:#111827;font-family:inherit;min-width:0}
        .oe-input:focus-visible,.oe-btn:focus-visible,.oe-step:focus-visible,.oe-x:focus-visible,.oe-result:focus-visible{outline:2px solid #2d8a4e;outline-offset:2px}
        .oe-input.err{border-color:#ef4444}
        .oe-step{width:34px;height:34px;border-radius:8px;border:1.5px solid #e5e7eb;background:#fff;color:#111827;font-size:17px;font-weight:700;cursor:pointer;line-height:1}
        .oe-btn{padding:9px 16px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;border:none;font-family:inherit;white-space:nowrap}
        .oe-btn:disabled{cursor:not-allowed;opacity:.55}
        .oe-result{display:flex;width:100%;gap:10px;align-items:center;padding:8px;border:none;background:#fff;border-radius:8px;cursor:pointer;text-align:left;font-family:inherit}
        .oe-result:hover{background:#f0fdf4}
        .oe-tag{font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;white-space:nowrap}
        .oe-err{font-size:11.5px;color:#dc2626;margin-top:4px}
        .oe-sec{margin:4px 0 16px}
        .oe-sec-h{font-size:11.5px;font-weight:800;color:#6b7280;text-transform:uppercase;letter-spacing:.5px;margin:0 0 8px}
        .oe-field{display:block;margin-bottom:10px;min-width:0}
        .oe-field>span{display:block;font-size:12px;font-weight:700;color:#374151;margin-bottom:4px}
        .oe-field .oe-input{width:100%;box-sizing:border-box}
        .oe-input[readonly]{background:#f9fafb;color:#6b7280}
        .oe-chip{padding:7px 11px;border-radius:999px;border:1.5px solid #e5e7eb;background:#fff;color:#374151;font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit;white-space:nowrap}
        .oe-chip[aria-pressed=true]{border-color:#2d8a4e;background:#f0fdf4;color:#166534}
        .oe-chip:focus-visible{outline:2px solid #2d8a4e;outline-offset:2px}
        .oe-note{font-size:11.5px;color:#9ca3af;margin-top:4px}
        .oe-row2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
        @media(max-width:479px){.oe-row2{grid-template-columns:minmax(0,1fr)}}
        @media(pointer:coarse){
          .oe-input{font-size:16px}
          .oe-step{width:44px;height:44px}
          .oe-btn{min-height:44px}
          .oe-chip{min-height:44px;font-size:14px}
        }
        @media(max-width:1023px){
          .oe-input{font-size:16px}
          .oe-step{width:44px;height:44px}
          .oe-btn{min-height:44px;font-size:15px}
        }
`;

/**
 * Open/close behaviour of an order panel: the back button / phone back gesture closes it (asking
 * first if there are changes), Escape closes or dismisses a prompt, Tab stays inside, the page
 * behind does not scroll, and the panel follows the visual viewport (footer above the keyboard).
 * onEscape: return true if it handled Escape itself (e.g. closed a "Remove this item?" prompt).
 */
export function usePanelShell({ historyKey, dirty, saving, onClose, onEscape, titleRef, panelRef }: {
  historyKey: string; dirty: boolean; saving: boolean; onClose: () => void; onEscape?: () => boolean;
  titleRef: React.RefObject<HTMLElement | null>; panelRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [askDiscard, setAskDiscard] = useState(false);
  const [vv, setVv] = useState<{ top: number; height: number } | null>(null);
  const dirtyRef = useRef(dirty);
  const askRef = useRef(askDiscard);
  const closedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const escRef = useRef<() => void>(() => {});

  function finish(cb: () => void) {
    if (closedRef.current) return;
    closedRef.current = true;
    if (window.history.state?.[historyKey]) window.history.back(); // drop the entry added on open
    cb();
  }
  function requestClose() {
    if (saving) return;
    if (dirtyRef.current) setAskDiscard(true); else finish(onClose);
  }

  useEffect(() => {
    window.history.pushState({ ...(window.history.state || {}), [historyKey]: true }, "", window.location.href);
    const onPop = () => {
      if (closedRef.current) return;
      if (dirtyRef.current) {
        window.history.pushState({ ...(window.history.state || {}), [historyKey]: true }, "", window.location.href);
        setAskDiscard(true);
      } else { closedRef.current = true; onCloseRef.current(); }
    };
    window.addEventListener("popstate", onPop);
    const html = document.documentElement, body = document.body;
    const prev = [html.style.overflow, body.style.overflow];
    html.style.overflow = "hidden"; body.style.overflow = "hidden";
    const v = window.visualViewport;
    const onVv = () => { if (v) setVv({ top: v.offsetTop, height: v.height }); };
    v?.addEventListener("resize", onVv); v?.addEventListener("scroll", onVv); onVv();
    titleRef.current?.focus();
    return () => {
      window.removeEventListener("popstate", onPop);
      html.style.overflow = prev[0]; body.style.overflow = prev[1];
      v?.removeEventListener("resize", onVv); v?.removeEventListener("scroll", onVv);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // latest values for the event listeners (updated right after every render, before any event)
  useLayoutEffect(() => {
    dirtyRef.current = dirty; askRef.current = askDiscard; onCloseRef.current = onClose;
    // Escape: listened for on the whole document (Safari does not focus buttons on click)
    escRef.current = () => {
      if (askRef.current) setAskDiscard(false);
      else if (onEscape?.()) { /* handled by the panel */ }
      else requestClose();
    };
  });
  useEffect(() => {
    const onDocKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); escRef.current(); } };
    document.addEventListener("keydown", onDocKey);
    return () => document.removeEventListener("keydown", onDocKey);
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Tab" && panelRef.current) {
      const f = [...panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]')].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }

  const sheetStyle: React.CSSProperties = vv ? { top: vv.top, height: vv.height } : {};
  return { askDiscard, setAskDiscard, finish, requestClose, onKeyDown, closedRef, sheetStyle };
}

/** "+ Add product" search box and results (Out of stock / Inactive tags). */
export function ProductSearch({ products, onPick, outOfStockLabel = "Out of stock", inputId = "oe-search" }: {
  products: CatalogueProduct[]; onPick: (p: CatalogueProduct) => void; outOfStockLabel?: string; inputId?: string;
}) {
  const [search, setSearch] = useState("");
  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return products.filter(p => String(p.name || "").toLowerCase().includes(q)).slice(0, 20);
  }, [search, products]);
  const resultsId = `${inputId}-results`;
  return (
    <div style={{ marginTop: "14px" }}>
      <label htmlFor={inputId} style={{ fontSize: "12px", fontWeight: 700, color: "#374151", display: "block", marginBottom: "6px" }}>+ Add product</label>
      <input id={inputId} className="oe-input" style={{ width: "100%", boxSizing: "border-box" }} placeholder="Search products…" value={search}
        onChange={e => setSearch(e.target.value)} autoComplete="off" aria-controls={resultsId} />
      {search.trim() && (
        <div id={resultsId} role="listbox" aria-label="Product search results" style={{ marginTop: "6px", border: "1px solid #f1f5f9", borderRadius: "10px", padding: "4px" }}>
          {results.length === 0 ? <div style={{ padding: "10px", fontSize: "13px", color: "#9ca3af" }}>No products found</div> : results.map(p => (
            <button key={p._id} type="button" role="option" aria-selected={false} className="oe-result" onClick={() => { onPick(p); setSearch(""); }} aria-label={`Add ${p.name}`}>
              {p.imageUrl ? <img src={cldImg(p.imageUrl, 100)} alt="" style={{ width: "36px", height: "36px", borderRadius: "6px", objectFit: "cover", flexShrink: 0 }} />
                : <span style={{ width: "36px", height: "36px", borderRadius: "6px", background: "#f0fdf4", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>🥬</span>}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#111827", overflowWrap: "anywhere" }}>{p.name}</span>
                <span style={{ display: "block", fontSize: "11.5px", color: "#9ca3af" }}>{p.quantityLabel || p.unit || ""}</span>
              </span>
              <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "3px" }}>
                <span style={{ fontSize: "13px", fontWeight: 700, color: "#111827" }}>{rupees(Number(p.price))}</span>
                {p.stock === 0 && <span className="oe-tag" style={{ background: "#fef2f2", color: "#ef4444" }}>{outOfStockLabel}</span>}
                {p.isActive === false && <span className="oe-tag" style={{ background: "#fef3c7", color: "#92400e" }}>Inactive</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
