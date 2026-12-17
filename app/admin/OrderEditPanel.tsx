"use client";
import { useMemo, useRef, useState } from "react";
import { cldImg } from "../lib/img";
import { isPerKg, qtyText, kg, inr2, rateUnit } from "../lib/orderItemText";
import { todayIn, type DeliveryConfig } from "../lib/deliverySlots";
import { MAX_QTY, ORDER_PANEL_CSS, ProductSearch, editRuleOf, qtyError, rupees, totalsOf, usePanelShell, weightError, type CatalogueProduct } from "./orderPanelKit";
import DeliveryDatePicker from "./DeliveryDatePicker";
import { PICK_DELIVERY_DATE, dayDateTime12, deliveryDateError, isIsoDate, latestDeliveryDate } from "./orderDates";
import CustomerName from "./CustomerName";
import EnglishNameField from "./EnglishNameField";

// Admin: edit an order's items and its delivery date. Side panel on ≥1024px, full-screen sheet on
// phones/tablets. The live summary is display-only; the server recalculates and its numbers are final.
// Delivered / cancelled orders: items are locked, only the delivery date can be changed.

const API = "/backend";
const MAX_PRICE = 100000;
const EDITABLE_STATUSES = ["pending", "confirmed", "out_for_delivery"];

interface Line {
  key: string;
  productId: string | null;     // null = old line without a catalogue product
  name: string;
  slug: string;
  qty: string;                  // as typed
  price: string;                // as typed
  imageUrl?: string;
  quantityLabel?: string;
  orig?: { qty: number; price: number }; // from the stored order (undefined for added lines)
  weight: string;               // actual weight in kg as typed ("" = not weighed) — per-kg lines only
  unitInfo?: CatalogueProduct;  // the product (for its unit / price unit)
}

export type { CatalogueProduct };
export interface EditableOrderItem { productId?: string | null; name: string; slug: string; quantity: number; price: number; weightKg?: number | null; }
export interface EditableOrder {
  _id: string; orderNumber: string; status: string; items?: EditableOrderItem[];
  subtotal: number; deliveryCharge: number; total: number; updatedAt?: string; createdAt?: string;
  deliverySlot?: string; deliveryDay?: string; deliveryDate?: string; orderedAt?: string;
  guestName?: string; user?: { name?: string; phone?: string } | null; createdBy?: { email?: string; at?: string } | null;
  guestPhone?: string;
  nameEnglish?: string; nameCorrection?: { by?: string; at?: string } | null; // admin display (server)
  deliveryWaived?: boolean; // admin waived the delivery charge (server; admin responses only)
  ruleFreeDeliveryFrom?: number; // delivery rule stored when the order was placed (server; admin responses only)
  ruleDeliveryCharge?: number;
}

/** 10-digit mobile like the server's grouping (strip non-digits and a leading 91), or "". */
const tenDigits = (p?: string) => { let d = String(p || "").replace(/\D/g, ""); if (d.length === 12 && d.startsWith("91")) d = d.slice(2); return d.length === 10 ? d : ""; };

interface Props {
  order: EditableOrder;
  products: CatalogueProduct[];
  deliveryLabel: string;
  deliveryCfg: DeliveryConfig;
  token: string;
  onClose: () => void;                       // closed without saving
  onSaved: (order: EditableOrder) => void;   // server copy of the updated order
  onPartialSave: (order: EditableOrder) => void; // items saved but the date was not: update the row, keep the panel open
  onReload: () => Promise<EditableOrder | null>; // fresh copy of this order (or null if gone)
  onUnauthorized: () => void;                // session expired → existing admin login behaviour
  onNameSaved?: () => void;                  // English name corrected (applies to all orders of the mobile)
}

let keySeq = 0;
const nextKey = () => `l${++keySeq}`;

function priceError(v: string) {
  const t = v.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return "Price, up to 2 decimals";
  const n = Number(t); return n <= 0 || n > MAX_PRICE ? `More than ₹0, at most ₹${MAX_PRICE}` : "";
}
const weighOf = (l: Line) => (l.unitInfo && isPerKg(l.unitInfo) && l.weight.trim() && !weightError(l.weight) ? Number(l.weight) : null);

// Lines from the stored order. Duplicate lines for the same product at the same price are merged
// (counts as a change that needs Save); same product at different prices stays separate.
function linesFromOrder(order: EditableOrder, products: CatalogueProduct[]): { lines: Line[]; merged: boolean } {
  const byId = new Map(products.map(p => [String(p._id), p]));
  const out: Line[] = []; let merged = false;
  for (const it of (Array.isArray(order.items) ? order.items : [])) {
    const pid = it.productId ? String(it.productId) : null;
    const same = out.find(l => (pid ? l.productId === pid : !l.productId && l.name === it.name) && l.orig && l.orig.price === it.price && !l.weight && typeof it.weightKg !== "number");
    if (same) {
      const q = Math.min(MAX_QTY, Number(same.qty) + Number(it.quantity));
      same.qty = String(q); merged = true; continue;
    }
    const p = pid ? byId.get(pid) : undefined;
    out.push({ key: nextKey(), productId: pid, name: it.name, slug: it.slug, qty: String(it.quantity), price: String(it.price),
      imageUrl: p?.imageUrl, quantityLabel: p?.quantityLabel, orig: { qty: it.quantity, price: it.price },
      weight: typeof it.weightKg === "number" ? String(it.weightKg) : "", unitInfo: p });
  }
  return { lines: out, merged };
}

export default function OrderEditPanel({ order: initialOrder, products, deliveryLabel, deliveryCfg, token, onClose, onSaved, onPartialSave, onReload, onUnauthorized, onNameSaved }: Props) {
  const [order, setOrder] = useState(initialOrder);
  const [baseItems, setBaseItems] = useState<EditableOrderItem[]>(Array.isArray(initialOrder.items) ? initialOrder.items : []); // "original" for change detection
  const init = useMemo(() => linesFromOrder(initialOrder, products), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [lines, setLines] = useState<Line[]>(init.lines);
  const [mergedOnOpen, setMergedOnOpen] = useState(init.merged);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<{ message: string; reload?: boolean } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({}); // server errors per line field
  const [deliveryDate, setDeliveryDate] = useState(initialOrder.deliveryDate || "");
  const [dateServerError, setDateServerError] = useState("");
  const [now] = useState(() => new Date());
  const [waived, setWaived] = useState(initialOrder.deliveryWaived === true); // "Waive delivery charge" tickbox
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // ── derived ───────────────────────────────────────────────────────────────
  const itemsEditable = EDITABLE_STATUSES.includes(order.status);
  const originalKey = useMemo(() => JSON.stringify(baseItems.map(i => [i.productId ? String(i.productId) : i.name, i.quantity, i.price, typeof i.weightKg === "number" ? i.weightKg : null])), [baseItems]);
  const currentKey = JSON.stringify(lines.map(l => [l.productId ?? l.name, Number(l.qty), Number(l.price), l.weight.trim() ? Number(l.weight) : null]));
  const waiveDirty = itemsEditable && waived !== (order.deliveryWaived === true);
  const itemsDirty = itemsEditable && (mergedOnOpen || currentKey !== originalKey || waiveDirty); // the waive is saved with the items
  const orderedAt = order.orderedAt || order.createdAt;
  const orderDay = orderedAt ? todayIn(deliveryCfg.timeZone, new Date(orderedAt)) : "";
  const dateDirty = !!deliveryDate && deliveryDate !== (order.deliveryDate || "");
  const dateError = dateServerError || (dateDirty ? deliveryDateError(deliveryDate, orderDay, deliveryCfg, now) : "");
  const dirty = itemsDirty || dateDirty;
  const invalid = itemsEditable && lines.some(l => qtyError(l.qty) || priceError(l.price) || weightError(l.weight));
  const dateMissing = !isIsoDate(deliveryDate);
  // a cleared (or still missing) delivery date: Save says "Pick a delivery date" instead of saving
  const blockedByDate = dateMissing && (dirty || !!order.deliveryDate);
  const canSave = !dateMissing && dirty && (!itemsEditable || lines.length > 0) && !invalid && !dateError && !saving;
  const saveEnabled = canSave || (blockedByDate && !saving);
  const before = { subtotal: order.subtotal, deliveryCharge: order.deliveryCharge, total: order.total };
  // nothing changed in items / waive → the order's totals as they are (no delivery change on open);
  // otherwise the order's OWN stored rule (never the current Store Info; older orders 600 / 50; waived → ₹0)
  const after = itemsDirty
    ? totalsOf(lines.map(l => ({ qty: qtyError(l.qty) ? 0 : Number(l.qty), price: priceError(l.price) ? 0 : Number(l.price), weight: weighOf(l) })), editRuleOf(order), waived)
    : before;
  const deliveryChanged = after.deliveryCharge !== before.deliveryCharge || waived !== (order.deliveryWaived === true);
  const deliveryText = (charge: number, w: boolean) => (charge === 0 ? (w ? "Free (waived)" : "FREE") : rupees(charge));
  const customer = order.guestName || order.user?.name || "Guest";

  const { askDiscard, setAskDiscard, finish, requestClose, onKeyDown, closedRef, sheetStyle } = usePanelShell({
    historyKey: "qfOrderEdit", dirty, saving, onClose, titleRef, panelRef,
    onEscape: () => { if (confirmRemove) { setConfirmRemove(null); return true; } return false; },
  });

  // ── editing ──────────────────────────────────────────────────────────────
  function update(key: string, patch: Partial<Line>) {
    setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)));
    setFieldErrors(fe => { const n = { ...fe }; delete n[`${key}.qty`]; delete n[`${key}.price`]; delete n[`${key}.weight`]; delete n[`${key}.product`]; return n; });
    setError(null);
  }
  function step(key: string, d: number) {
    const l = lines.find(x => x.key === key); if (!l) return;
    const n = qtyError(l.qty) ? 1 : Math.min(MAX_QTY, Math.max(1, Number(l.qty) + d));
    update(key, { qty: String(n) });
  }
  function remove(key: string) {
    setLines(ls => ls.filter(l => l.key !== key)); setConfirmRemove(null); setError(null);
  }
  function addProduct(p: CatalogueProduct) {
    const pid = String(p._id);
    const existing = lines.find(l => l.productId === pid);
    if (existing) step(existing.key, +1);
    else setLines(ls => [...ls, { key: nextKey(), productId: pid, name: p.name, slug: p.slug, qty: "1", price: String(p.price), imageUrl: p.imageUrl, quantityLabel: p.quantityLabel, weight: "", unitInfo: p }]);
    setError(null);
  }
  function chooseDate(iso: string) { setDeliveryDate(iso); setDateServerError(""); setError(null); }

  // ── save: items first (if changed and editable), then the delivery date — each with its own conflict check ──
  async function send(url: string, body: object) {
    return fetch(url, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  }
  async function save() {
    if (savingRef.current) return;
    if (blockedByDate) { setError({ message: PICK_DELIVERY_DATE }); return; }
    if (!canSave) return;
    savingRef.current = true; setSaving(true); setError(null); setFieldErrors({}); setDateServerError("");
    let cur: EditableOrder = order, itemsSaved = false;
    try {
      if (itemsDirty) {
        const r = await send(`${API}/api/orders/${order._id}/items`, {
          items: lines.map(l => ({ productId: l.productId, name: l.name, slug: l.slug, quantity: Number(l.qty), price: Number(l.price), ...(weighOf(l) !== null ? { weightKg: weighOf(l) } : {}) })),
          expectedUpdatedAt: order.updatedAt || order.createdAt,
          deliveryWaived: waived,
        });
        if (r.status === 401) { closedRef.current = true; onUnauthorized(); return; }
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          if (r.status === 409) { setError({ message: d.message || "This order was changed by someone else. Reload and try again.", reload: true }); return; }
          const m = /^items\.(\d+)\.(quantity|price|productId|weightKg)$/.exec(d.field || "");
          if (m && lines[Number(m[1])]) {
            const which = m[2] === "quantity" ? "qty" : m[2] === "price" ? "price" : m[2] === "weightKg" ? "weight" : "product";
            setFieldErrors({ [`${lines[Number(m[1])].key}.${which}`]: d.message });
          } else setError({ message: d.message || `Couldn't save (error ${r.status}).` });
          return;
        }
        cur = { ...d, createdBy: d.createdBy ?? order.createdBy }; itemsSaved = true;
      }
      if (dateDirty) {
        const r = await send(`${API}/api/orders/${order._id}/delivery`, { deliveryDate, expectedUpdatedAt: cur.updatedAt || cur.createdAt });
        if (r.status === 401) { closedRef.current = true; onUnauthorized(); return; }
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          const msg = d.message || `Couldn't save the delivery date (error ${r.status}).`;
          if (itemsSaved) {
            // the items are saved: show that, keep the panel open with the saved copy as the new original
            setOrder(cur); setBaseItems(Array.isArray(cur.items) ? cur.items : []); setMergedOnOpen(false);
            setLines(linesFromOrder(cur, products).lines); setWaived(cur.deliveryWaived === true); onPartialSave(cur);
            setError({ message: `Items saved. The delivery date was not saved: ${msg}`, reload: r.status === 409 });
          } else if (r.status === 409) setError({ message: msg, reload: true });
          else if (d.field === "deliveryDate") setDateServerError(msg);
          else setError({ message: msg });
          return;
        }
        cur = d;
      }
      finish(() => onSaved(cur));
    } catch {
      if (itemsSaved) { setOrder(cur); setBaseItems(Array.isArray(cur.items) ? cur.items : []); setMergedOnOpen(false); setLines(linesFromOrder(cur, products).lines); setWaived(cur.deliveryWaived === true); onPartialSave(cur); }
      setError({ message: itemsSaved ? "Items saved. The delivery date was not saved — check your connection and try again." : "Couldn't save. Check your connection and try again." });
    } finally {
      savingRef.current = false; setSaving(false);
    }
  }
  async function reload() {
    setError(null);
    const fresh = await onReload();
    if (!fresh) { setError({ message: "This order no longer exists." }); return; }
    const next = linesFromOrder(fresh, products);
    setOrder(fresh); setLines(next.lines); setMergedOnOpen(next.merged); setFieldErrors({}); setConfirmRemove(null);
    setBaseItems(Array.isArray(fresh.items) ? fresh.items : []); // the fresh copy is the new "original"
    setDeliveryDate(fresh.deliveryDate || ""); setDateServerError(""); setWaived(fresh.deliveryWaived === true);
  }

  return (
    <div className="oe-root adm-root" role="presentation">
      <style>{ORDER_PANEL_CSS}</style>
      <div className="oe-backdrop adm-backdrop" onClick={requestClose} />
      <div ref={panelRef} className="oe-panel adm-panel wide" role="dialog" aria-modal="true" aria-labelledby="oe-title" onKeyDown={onKeyDown} style={sheetStyle}>
        <div className="oe-head adm-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="oe-title" ref={titleRef} tabIndex={-1} className="adm-title">
              Edit order <span style={{ color: "#2d8a4e" }}>{order.orderNumber}</span>
            </h2>
            <div className="adm-sub">
              <CustomerName name={customer} english={order.nameEnglish} style={{ color: "#374151" }} originalStyle={{ color: "#9ca3af" }} />{deliveryLabel ? ` · Delivery: ${deliveryLabel}` : ""}
            </div>
          </div>
          <button type="button" className="oe-x adm-x" onClick={requestClose} aria-label="Close edit order panel">✕</button>
        </div>

        <div className="oe-body adm-body">
          <section className="oe-sec" aria-label="Dates" data-edit-dates>
            <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "10px" }}>
              <span style={{ fontWeight: 700, color: "#374151" }}>Order date: </span>
              <span translate="no" className="notranslate" data-order-date>{orderedAt ? dayDateTime12(new Date(orderedAt), deliveryCfg.timeZone) : "—"}</span>
            </div>
            <DeliveryDatePicker id="oe-delivery" value={deliveryDate} onChange={chooseDate} cfg={deliveryCfg} now={now}
              min={orderDay} max={latestDeliveryDate(deliveryCfg, now)} error={dateError} />
          </section>

          <section className="oe-sec" aria-label="Customer name in English">
            <EnglishNameField id="oe-name-en" apiBase={API} token={token} orderId={order._id}
              value={order.nameEnglish || customer} correction={order.nameCorrection}
              hasMobile={!!tenDigits(order.guestPhone || order.user?.phone)}
              onSaved={r => { setOrder(o => ({ ...o, nameEnglish: r.nameEnglish, nameCorrection: r.nameCorrection })); onNameSaved?.(); }}
              onUnauthorized={onUnauthorized} />
          </section>

          {!itemsEditable && (
            <p style={{ fontSize: "12.5px", color: "#92400e", background: "#fffbeb", borderRadius: "8px", padding: "9px 12px" }} data-items-locked>
              {`${order.status === "delivered" ? "Delivered" : "Cancelled"} order: items can't be changed. You can still change the delivery date.`}
            </p>
          )}
          {itemsEditable && lines.length === 0 && (
            <p style={{ fontSize: "13px", color: "#b91c1c", background: "#fef2f2", borderRadius: "8px", padding: "10px 12px" }}>An order needs at least one item. Add a product below.</p>
          )}
          {lines.map(l => {
            const qErr = fieldErrors[`${l.key}.qty`] || qtyError(l.qty);
            const pErr = fieldErrors[`${l.key}.price`] || priceError(l.price);
            const perKg = !!l.unitInfo && isPerKg(l.unitInfo);
            const wErr = perKg ? fieldErrors[`${l.key}.weight`] || weightError(l.weight) : "";
            const lineAmount = !qtyError(l.qty) && !priceError(l.price) && !wErr ? (weighOf(l) !== null ? Math.round(Number(l.price) * 100 * (weighOf(l) as number)) / 100 : Math.round(Number(l.price) * 100) * Number(l.qty) / 100) : null;
            return (
              <div key={l.key} className="oe-line" data-line={l.name}>
                {l.imageUrl ? <img src={cldImg(l.imageUrl, 100)} alt="" style={{ width: "44px", height: "44px", borderRadius: "8px", objectFit: "cover" }} />
                  : <div style={{ width: "44px", height: "44px", borderRadius: "8px", background: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px" }}>🥬</div>}
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                    <div style={{ fontWeight: 600, color: "#111827", fontSize: "13.5px", overflowWrap: "anywhere" }}>
                      {l.name}{!l.orig && <span className="oe-tag" style={{ marginLeft: "6px", background: "#f0fdf4", color: "#2d8a4e" }}>New</span>}
                      {l.quantityLabel && <div style={{ fontSize: "11.5px", color: "#9ca3af", fontWeight: 400 }}>{l.quantityLabel}</div>}
                    </div>
                    <div style={{ fontWeight: 700, color: "#111827", whiteSpace: "nowrap", fontSize: "13.5px" }} aria-label={`Line amount for ${l.name}`}>{lineAmount === null ? "—" : rupees(lineAmount)}</div>
                  </div>
                  {!itemsEditable ? (
                    <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }} data-locked-line>
                      {(l.unitInfo ? qtyText({ name: l.name, quantity: Number(l.qty), price: Number(l.price), weightKg: weighOf(l) }, l.unitInfo) : `× ${l.qty}`)} · ₹{Number(l.price)}/{l.unitInfo ? rateUnit(l.unitInfo) : "ea"}
                    </div>
                  ) : confirmRemove === l.key ? (
                    <div className="oe-ctrls" role="alertdialog" aria-label={`Remove ${l.name}?`}>
                      <span style={{ fontSize: "13px", color: "#374151" }}>Remove this item?</span>
                      <button type="button" className="oe-btn" style={{ background: "#fef2f2", color: "#ef4444" }} onClick={() => remove(l.key)} aria-label={`Confirm remove ${l.name}`}>Remove</button>
                      <button type="button" className="oe-btn" style={{ background: "#f3f4f6", color: "#374151" }} onClick={() => setConfirmRemove(null)}>Keep</button>
                    </div>
                  ) : (
                    <div className="oe-ctrls">
                      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <button type="button" className="oe-step" onClick={() => step(l.key, -1)} disabled={!qtyError(l.qty) && Number(l.qty) <= 1} aria-label={`Decrease quantity of ${l.name}`}>−</button>
                        <input className={`oe-input${qErr ? " err" : ""}`} value={l.qty} inputMode="numeric" style={{ width: "58px", textAlign: "center" }}
                          aria-label={`Quantity of ${l.name}`} aria-invalid={!!qErr} onChange={e => update(l.key, { qty: e.target.value })} />
                        <button type="button" className="oe-step" onClick={() => step(l.key, +1)} disabled={!qtyError(l.qty) && Number(l.qty) >= MAX_QTY} aria-label={`Increase quantity of ${l.name}`}>+</button>
                      </div>
                      {perKg && (
                        <label style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#6b7280" }}>
                          Weight (kg)
                          <input className={`oe-input${wErr ? " err" : ""}`} value={l.weight} inputMode="decimal" step="0.05" placeholder="e.g. 1.70" style={{ width: "80px" }}
                            aria-label={`Weight in kg of ${l.name}`} aria-invalid={!!wErr} onChange={e => update(l.key, { weight: e.target.value })} />
                        </label>
                      )}
                      <label style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#6b7280" }}>
                        ₹<input className={`oe-input${pErr ? " err" : ""}`} value={l.price} inputMode="decimal" style={{ width: "86px" }}
                          aria-label={`Price per unit of ${l.name}`} aria-invalid={!!pErr} onChange={e => update(l.key, { price: e.target.value })} />/{l.unitInfo ? rateUnit(l.unitInfo) : "ea"}
                      </label>
                      <button type="button" className="oe-btn" style={{ background: "#fef2f2", color: "#ef4444", marginLeft: "auto", padding: "7px 10px" }}
                        onClick={() => setConfirmRemove(l.key)} aria-label={`Remove ${l.name}`}>🗑 Remove</button>
                    </div>
                  )}
                  {qErr && <div className="oe-err" role="alert">Quantity: {qErr}</div>}
                  {pErr && <div className="oe-err" role="alert">Price: {pErr}</div>}
                  {wErr && <div className="oe-err" role="alert">Weight: {wErr}</div>}
                  {itemsEditable && perKg && lineAmount !== null && (
                    <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }} data-weigh-text>
                      {weighOf(l) !== null ? `${kg(weighOf(l) as number)} kg` : qtyText({ name: l.name, quantity: Number(l.qty), price: Number(l.price) }, l.unitInfo)} × ₹{Number(l.price)}/kg = {inr2(lineAmount)}
                    </div>
                  )}
                  {fieldErrors[`${l.key}.product`] && <div className="oe-err" role="alert">{fieldErrors[`${l.key}.product`]}</div>}
                </div>
              </div>
            );
          })}

          {itemsEditable && <ProductSearch products={products} onPick={addProduct} />}

          {itemsEditable && (
            <label data-waive style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "13.5px", color: "#374151", cursor: "pointer", marginTop: "14px", padding: "10px 12px", background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: "10px" }}>
              <input type="checkbox" checked={waived} onChange={e => { setWaived(e.target.checked); setError(null); }}
                style={{ width: "18px", height: "18px", accentColor: "#2d8a4e", flexShrink: 0, margin: "1px 0 0" }} aria-describedby="oe-waive-hint" />
              <span>
                <span style={{ fontWeight: 600 }}>Waive delivery charge</span>
                <span id="oe-waive-hint" style={{ display: "block", fontSize: "11.5px", color: "#6b7280", marginTop: "2px" }}>Delivery ₹0 for this order. Untick to charge the normal rule again.</span>
              </span>
            </label>
          )}
        </div>

        <div className="oe-foot adm-foot">
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: "3px", fontSize: "13px", color: "#374151", marginBottom: "10px" }} aria-live="polite">
            <span>Subtotal</span><span data-summary="subtotal">{rupees(before.subtotal)} → <strong>{rupees(after.subtotal)}</strong></span>
            <span>Delivery</span><span data-summary="delivery">{deliveryChanged ? <>{deliveryText(before.deliveryCharge, order.deliveryWaived === true)} → <strong>{deliveryText(after.deliveryCharge, waived)}</strong></> : deliveryText(before.deliveryCharge, order.deliveryWaived === true)}</span>
            <span style={{ fontWeight: 800, color: "#111827" }}>Total</span><span data-summary="total" style={{ fontWeight: 800, color: "#111827" }}>{rupees(before.total)} → {rupees(after.total)}</span>
          </div>
          {error && (
            <div role="alert" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "9px 12px", fontSize: "12.5px", color: "#dc2626", marginBottom: "10px", display: "flex", gap: "10px", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <span>{error.message}</span>
              {error.reload && <button type="button" className="oe-btn" style={{ background: "#fff", color: "#dc2626", border: "1px solid #fecaca" }} onClick={reload}>Reload order</button>}
            </div>
          )}
          {askDiscard ? (
            <div role="alertdialog" aria-label="Discard changes?" className="adm-ask">
              <span>Discard changes?</span>
              <button type="button" className="adm-btn" onClick={() => setAskDiscard(false)} autoFocus>Keep editing</button>
              <button type="button" className="adm-btn danger" onClick={() => finish(onClose)}>Discard</button>
            </div>
          ) : (
            <div className="adm-actions">
              <button type="button" className="adm-btn" onClick={requestClose}>Cancel</button>
              <button type="button" className="adm-btn primary" style={saveEnabled ? undefined : { background: "#e5e7eb", color: "#9ca3af", opacity: 1 }} onClick={save} disabled={!saveEnabled} aria-label="Save order changes">
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
