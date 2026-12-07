"use client";
// Admin: enter an order a customer placed by WhatsApp or phone (also late entries). Same panel style
// as Edit order: side panel on ≥1024px, full-screen sheet on phones/tablets.
// Prices come from the server (current product prices); the totals here are a live preview of the
// same rule and the server's numbers are what get saved. No emails are sent for these orders.
import { useEffect, useMemo, useRef, useState } from "react";
import { cldImg } from "../lib/img";
import { isPerKg, qtyText, kg, inr2, rateUnit } from "../lib/orderItemText";
import { todayIn, type DeliveryConfig } from "../lib/deliverySlots";
import { MAX_QTY, ORDER_PANEL_CSS, ProductSearch, qtyError, rupees, totalsOf, usePanelShell, weightError, type CatalogueProduct } from "./orderPanelKit";
import DeliveryDatePicker from "./DeliveryDatePicker";
import type { EditableOrder } from "./OrderEditPanel";
import { normalizeMobile } from "./mobile";
import { hasEnglishName } from "./CustomerName";
import { PICK_DELIVERY_DATE, dayDateTime12, deliveryDateError, earliestOrderDate, fullDayDate, isIsoDate, latestDeliveryDate, orderedAtError, zonedLocal, zonedLocalToDate } from "./orderDates";

const API = "/backend";

interface Line { key: string; product: CatalogueProduct; qty: string; weight: string }
interface Lookup {
  mobile: string;
  account: { id: string; name: string; email: string; phone: string } | null;
  prefill: { name: string; email: string; address: string; city: string };
  openOrders: { _id: string; orderNumber: string; deliveryDate: string; deliverySlot: string; status: string }[];
  nameEnglish?: string; // English name of the found customer (admin display)
}
type CreatedOrder = EditableOrder; // the server's copy of the new order (same shape as the list rows)

interface Props {
  products: CatalogueProduct[];
  deliveryCfg: DeliveryConfig;
  token: string;
  onClose: () => void;
  onCreated: (order: CreatedOrder) => void;
  onEditExisting: (orderId: string) => void;   // "edit that order instead"
  onUnauthorized: () => void;
}

let keySeq = 0;
const nextKey = () => `n${++keySeq}`;
const weighOf = (l: Line) => (isPerKg(l.product) && l.weight.trim() && !weightError(l.weight) ? Number(l.weight) : null);
const STATUS_OPTIONS = [["confirmed", "Confirmed"], ["pending", "Pending"], ["delivered", "Delivered"]] as const;

export default function NewOrderPanel({ products, deliveryCfg, token, onClose, onCreated, onEditExisting, onUnauthorized }: Props) {
  const tz = deliveryCfg.timeZone;
  const [openedAt] = useState(() => new Date());
  const [mobile, setMobile] = useState("");
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [lookupState, setLookupState] = useState<"idle" | "loading" | "error">("idle");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Pune");
  const [notes, setNotes] = useState("");
  const [orderedLocal, setOrderedLocal] = useState(() => zonedLocal(new Date(), tz));
  const [orderedTouched, setOrderedTouched] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [source, setSource] = useState<"whatsapp" | "phone">("whatsapp");
  const [status, setStatus] = useState("confirmed");
  const [lines, setLines] = useState<Line[]>([]);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [tick, setTick] = useState(() => Date.now()); // "now" for the rules, refreshed while the panel is open
  const showsNow = !orderedLocal; // the "Order date: now (…)" line shows the clock, so refresh it more often then
  useEffect(() => { const t = setInterval(() => setTick(Date.now()), showsNow ? 5_000 : 30_000); return () => clearInterval(t); }, [showsNow]);
  const now = useMemo(() => new Date(tick), [tick]);

  const ten = normalizeMobile(mobile);
  const linked = lookup && lookup.mobile === ten ? lookup.account : null;
  const activeProducts = useMemo(() => products.filter(p => p.isActive !== false), [products]);

  // ── customer lookup by mobile (account → linked + locked; guest → pre-filled from their last order) ──
  const lastLookup = useRef("");
  const lookupRef = useRef<Lookup | null>(null);
  useEffect(() => {
    if (!ten || ten === lastLookup.current) return;
    const t = setTimeout(async () => {
      lastLookup.current = ten; setLookupState("loading");
      try {
        const r = await fetch(`${API}/api/orders/admin/customer?mobile=${encodeURIComponent(ten)}`, { headers: { Authorization: `Bearer ${token}` } });
        if (r.status === 401) { onUnauthorized(); return; }
        if (!r.ok) { setLookupState("error"); return; }
        const d: Lookup = await r.json();
        if (lastLookup.current !== ten) return;
        const wasLinked = !!lookupRef.current?.account;
        lookupRef.current = d; setLookup(d);
        if (d.account) { setName(d.account.name || ""); setEmail(d.account.email || ""); }
        else if (wasLinked) { setName(d.prefill.name); setEmail(d.prefill.email); } // the previous account's name/email no longer apply
        else {
          setName(n => n.trim() ? n : d.prefill.name);
          setEmail(e => e.trim() ? e : d.prefill.email);
        }
        setAddress(a => a.trim() ? a : d.prefill.address);
        setCity(c => (!c.trim() || c === "Pune") && d.prefill.city ? d.prefill.city : c);
        setLookupState("idle");
      } catch { setLookupState("error"); }
    }, 250);
    return () => clearTimeout(t);
  }, [ten, token]); // eslint-disable-line react-hooks/exhaustive-deps

  // New order date: a chosen delivery date that is now before it is cleared (quick picks follow the order date).
  // An empty order date (the browser's "Clear") means "now" — there is never an order without a date.
  function changeOrdered(local: string) {
    setOrderedLocal(local);
    if (!local) setTick(Date.now());
    const d = local ? zonedLocalToDate(local, tz) : new Date(), day = d ? todayIn(tz, d) : "";
    if (day && deliveryDate && deliveryDate < day) { setDeliveryDate(""); clearServer("deliveryDate"); }
  }

  // ── derived ───────────────────────────────────────────────────────────────
  const orderedIsNow = showsNow; // cleared or empty → saved as the time of "Create order"
  const orderedDate = orderedIsNow ? now : zonedLocalToDate(orderedLocal, tz);
  const orderDay = orderedDate ? todayIn(tz, orderedDate) : "";
  const errs: Record<string, string> = {
    "customer.mobile": ten ? "" : mobile.trim() ? "Enter a 10-digit mobile number." : "Enter the customer's mobile number.",
    "customer.name": linked || name.trim() ? "" : "Enter the customer's full name.",
    "customer.email": linked || !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "" : "Enter a valid email address, or leave it empty.",
    "customer.address": address.trim() ? "" : "Enter the delivery address.",
    orderedAt: orderedIsNow ? "" : orderedAtError(orderedLocal, deliveryCfg, now),
    deliveryDate: deliveryDateError(deliveryDate, orderDay, deliveryCfg, now),
    items: lines.length ? "" : "Add at least one product.",
  };
  const lineErr = (l: Line) => qtyError(l.qty) || (isPerKg(l.product) ? weightError(l.weight) : "");
  const hasErrors = Object.values(errs).some(Boolean) || lines.some(lineErr);
  const err = (k: string) => serverErrors[k] || (showErrors || (k === "orderedAt" && orderedTouched) || (k === "deliveryDate" && !!deliveryDate) ? errs[k] : "");
  const totals = totalsOf(lines.map(l => ({ qty: qtyError(l.qty) ? 0 : Number(l.qty), price: Number(l.product.price), weight: weighOf(l) })));
  const duplicates = lookup && lookup.mobile === ten && deliveryDate ? lookup.openOrders.filter(o => o.deliveryDate === deliveryDate) : [];
  const dirty = !!(mobile.trim() || name.trim() || email.trim() || address.trim() || notes.trim() || deliveryDate || lines.length || orderedTouched
    || source !== "whatsapp" || status !== "confirmed" || city.trim() !== "Pune");

  const { askDiscard, setAskDiscard, finish, requestClose, onKeyDown, closedRef, sheetStyle } = usePanelShell({
    historyKey: "qfOrderNew", dirty, saving, onClose, titleRef, panelRef,
    onEscape: () => { if (confirmRemove) { setConfirmRemove(null); return true; } return false; },
  });

  function clearServer(...keys: string[]) { setServerErrors(s => { const n = { ...s }; for (const k of keys) delete n[k]; return n; }); setError(""); }
  function updateLine(key: string, patch: Partial<Line>) {
    setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)));
    setServerErrors({}); setError("");
  }
  function step(key: string, d: number) {
    const l = lines.find(x => x.key === key); if (!l) return;
    updateLine(key, { qty: String(qtyError(l.qty) ? 1 : Math.min(MAX_QTY, Math.max(1, Number(l.qty) + d))) });
  }
  function addProduct(p: CatalogueProduct) {
    const existing = lines.find(l => l.product._id === p._id);
    if (existing) step(existing.key, +1);
    else setLines(ls => [...ls, { key: nextKey(), product: p, qty: "1", weight: "" }]);
    clearServer("items");
  }

  // ── create ───────────────────────────────────────────────────────────────
  async function create() {
    if (savingRef.current) return; // one click = one order
    setShowErrors(true);
    if (!isIsoDate(deliveryDate)) { setError(PICK_DELIVERY_DATE); return; }
    if (hasErrors || !orderedDate) { setError("Please fix the highlighted fields."); return; }
    const orderedAtToSave = orderedIsNow ? new Date() : orderedDate;
    savingRef.current = true; setSaving(true); setError(""); setServerErrors({});
    try {
      const r = await fetch(`${API}/api/orders/admin`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: { mobile: ten, name: name.trim(), email: email.trim(), address: address.trim(), city: city.trim() },
          notes: notes.trim(), orderedAt: orderedAtToSave.toISOString(), deliveryDate, source, status,
          items: lines.map(l => ({ productId: l.product._id, quantity: Number(l.qty), ...(weighOf(l) !== null ? { weightKg: weighOf(l) } : {}) })),
        }),
      });
      if (r.status === 401) { closedRef.current = true; onUnauthorized(); return; }
      const d = await r.json().catch(() => ({}));
      if (r.status === 201) { finish(() => onCreated(d)); return; }
      const m = /^items\.(\d+)\.(quantity|weightKg|productId)$/.exec(d.field || "");
      if (m && lines[Number(m[1])]) setServerErrors({ [`${lines[Number(m[1])].key}.${m[2]}`]: d.message });
      else if (d.field) setServerErrors({ [d.field]: d.message });
      setError(d.message || `Couldn't create the order (error ${r.status}).`);
    } catch {
      setError("Couldn't create the order. Check your connection and try again.");
    } finally {
      savingRef.current = false; setSaving(false);
    }
  }

  const fieldClass = (k: string) => `oe-input${err(k) ? " err" : ""}`;
  return (
    <div className="oe-root" role="presentation">
      <style>{ORDER_PANEL_CSS}</style>
      <div className="oe-backdrop" onClick={requestClose} />
      <div ref={panelRef} className="oe-panel" role="dialog" aria-modal="true" aria-labelledby="no-title" onKeyDown={onKeyDown} style={sheetStyle} data-new-order>
        <div className="oe-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="no-title" ref={titleRef} tabIndex={-1} style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#111827", outline: "none" }}>Add order</h2>
            <div style={{ fontSize: "12.5px", color: "#6b7280", marginTop: "3px" }}>For an order received by WhatsApp or phone. No message is sent to the customer.</div>
          </div>
          <button type="button" className="oe-x" onClick={requestClose} aria-label="Close new order panel">✕</button>
        </div>

        <div className="oe-body">
          {/* ── Customer ── */}
          <section className="oe-sec" aria-labelledby="no-cust">
            <h3 id="no-cust" className="oe-sec-h">Customer</h3>
            <label className="oe-field">
              <span>Mobile number *</span>
              <input className={fieldClass("customer.mobile")} type="tel" inputMode="numeric" autoComplete="off" placeholder="10-digit mobile" value={mobile}
                onChange={e => { setMobile(e.target.value); clearServer("customer.mobile"); }} aria-invalid={!!err("customer.mobile")} name="mobile" />
              {err("customer.mobile") && <div className="oe-err" role="alert">{err("customer.mobile")}</div>}
            </label>
            <div aria-live="polite" style={{ fontSize: "12px", marginTop: "-4px", marginBottom: "10px" }} data-customer-match>
              {ten && lookupState === "loading" && <span style={{ color: "#6b7280" }}>Looking up this number…</span>}
              {ten && lookupState === "error" && <span style={{ color: "#b45309" }}>Couldn&apos;t look up this number — you can still enter the details.</span>}
              {ten && lookupState === "idle" && lookup?.mobile === ten && (lookup.account
                ? <span style={{ color: "#166534" }}>✓ Customer account found — the order is linked to it and shows in their My Orders. Name, mobile and email come from the account.</span>
                : <span style={{ color: "#6b7280" }}>{lookup.prefill.name ? "No account — guest order. Details filled in from their last order." : "New customer — saved as a guest order (no account is created)."}</span>)}
            </div>
            <div className="oe-row2">
              <label className="oe-field">
                <span>Full name *</span>
                <input className={fieldClass("customer.name")} value={name} readOnly={!!linked} onChange={e => { setName(e.target.value); clearServer("customer.name"); }} autoComplete="off" name="name" />
                {err("customer.name") && <div className="oe-err" role="alert">{err("customer.name")}</div>}
                {/* the found customer's English name, while the name is still theirs */}
                {lookup && lookup.mobile === ten && hasEnglishName(name, lookup.nameEnglish)
                  && name.trim() === (lookup.account ? lookup.account.name : lookup.prefill.name).trim()
                  && <div className="oe-note" data-name-english>In English: <b style={{ color: "#374151" }}>{lookup.nameEnglish}</b></div>}
              </label>
              <label className="oe-field">
                <span>Email (optional)</span>
                <input className={fieldClass("customer.email")} type="email" inputMode="email" value={email} readOnly={!!linked} onChange={e => { setEmail(e.target.value); clearServer("customer.email"); }} autoComplete="off" name="email" />
                {err("customer.email") && <div className="oe-err" role="alert">{err("customer.email")}</div>}
              </label>
            </div>
            <label className="oe-field">
              <span>Delivery address *</span>
              <textarea className={fieldClass("customer.address")} rows={2} value={address} onChange={e => { setAddress(e.target.value); clearServer("customer.address"); }} name="address" style={{ resize: "vertical" }} />
              {err("customer.address") && <div className="oe-err" role="alert">{err("customer.address")}</div>}
            </label>
            <label className="oe-field">
              <span>City</span>
              <input className="oe-input" value={city} onChange={e => setCity(e.target.value)} name="city" autoComplete="off" />
            </label>
          </section>

          {/* ── Dates ── */}
          <section className="oe-sec" aria-labelledby="no-dates">
            <h3 id="no-dates" className="oe-sec-h">Dates</h3>
            <label className="oe-field">
              <span>Order date &amp; time (India time)</span>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                <input className={fieldClass("orderedAt")} type="datetime-local" value={orderedLocal} max={zonedLocal(now, tz)} min={`${earliestOrderDate(deliveryCfg, now)}T00:00`}
                  onChange={e => { changeOrdered(e.target.value); setOrderedTouched(true); clearServer("orderedAt"); }} aria-invalid={!!err("orderedAt")} style={{ maxWidth: "240px" }} name="orderedAt" />
                <button type="button" className="oe-chip" onClick={() => { changeOrdered(zonedLocal(new Date(), tz)); setOrderedTouched(false); clearServer("orderedAt"); }}>Now</button>
              </div>
              {orderedDate && (
                <div style={{ fontSize: "13px", fontWeight: 700, color: "#111827", marginTop: "6px" }} translate="no" className="notranslate" data-ordered-line>
                  <span style={{ color: "#166534" }} aria-hidden="true">✓ </span>Order date: {orderedIsNow
                    ? <>now (<span data-ordered-text>{dayDateTime12(orderedDate, tz)}</span>)</>
                    : <span data-ordered-text>{dayDateTime12(orderedDate, tz)}</span>}
                </div>
              )}
              {err("orderedAt") && <div className="oe-err" role="alert">{err("orderedAt")}</div>}
            </label>
            <DeliveryDatePicker id="no-delivery" value={deliveryDate} onChange={iso => { setDeliveryDate(iso); clearServer("deliveryDate"); }} cfg={deliveryCfg} now={now}
              min={orderDay} max={latestDeliveryDate(deliveryCfg, now)} error={err("deliveryDate")} />
            {duplicates.length > 0 && (
              <div role="status" data-duplicate style={{ marginTop: "10px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "9px 12px", fontSize: "12.5px", color: "#92400e" }}>
                {duplicates.map(o => (
                  <div key={o._id} style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
                    <span><strong>{o.orderNumber}</strong> already exists for this customer on <span translate="no" className="notranslate">{fullDayDate(o.deliveryDate)}</span> — edit that order instead?</span>
                    <button type="button" className="oe-btn" style={{ background: "#fff", color: "#92400e", border: "1px solid #fde68a", padding: "6px 10px" }} onClick={() => finish(() => onEditExisting(o._id))}>Edit {o.orderNumber}</button>
                  </div>
                ))}
                <div style={{ marginTop: "4px", color: "#b45309" }}>You can still create a new order.</div>
              </div>
            )}
          </section>

          {/* ── Source, status, instructions ── */}
          <section className="oe-sec" aria-labelledby="no-more">
            <h3 id="no-more" className="oe-sec-h">Order</h3>
            <div className="oe-row2">
              <div className="oe-field" role="group" aria-labelledby="no-source">
                <span id="no-source">Source</span>
                <div style={{ display: "flex", gap: "6px" }}>
                  {([["whatsapp", "WhatsApp"], ["phone", "Phone"]] as const).map(([v, label]) => (
                    <button key={v} type="button" className="oe-chip" aria-pressed={source === v} onClick={() => setSource(v)}>{label}</button>
                  ))}
                </div>
              </div>
              <label className="oe-field">
                <span>Status</span>
                <select className="oe-input" value={status} onChange={e => setStatus(e.target.value)} name="status">
                  {STATUS_OPTIONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
              </label>
            </div>
            <label className="oe-field">
              <span>Special instructions (optional)</span>
              <textarea className="oe-input" rows={2} value={notes} onChange={e => setNotes(e.target.value)} name="notes" style={{ resize: "vertical" }} />
            </label>
          </section>

          {/* ── Items ── */}
          <section className="oe-sec" aria-labelledby="no-items">
            <h3 id="no-items" className="oe-sec-h">Items</h3>
            {lines.length === 0 && (
              <p style={{ fontSize: "13px", color: err("items") ? "#b91c1c" : "#6b7280", background: err("items") ? "#fef2f2" : "#f9fafb", borderRadius: "8px", padding: "10px 12px", margin: 0 }} role={err("items") ? "alert" : undefined}>
                {err("items") || "No products yet. Search below to add them."}
              </p>
            )}
            {lines.map(l => {
              const perKg = isPerKg(l.product);
              const qErr = serverErrors[`${l.key}.quantity`] || qtyError(l.qty);
              const wErr = perKg ? serverErrors[`${l.key}.weightKg`] || weightError(l.weight) : "";
              const price = Number(l.product.price);
              const lineAmount = !qtyError(l.qty) && !wErr ? (weighOf(l) !== null ? Math.round(price * 100 * (weighOf(l) as number)) / 100 : Math.round(price * 100) * Number(l.qty) / 100) : null;
              return (
                <div key={l.key} className="oe-line" data-line={l.product.name}>
                  {l.product.imageUrl ? <img src={cldImg(l.product.imageUrl, 100)} alt="" style={{ width: "44px", height: "44px", borderRadius: "8px", objectFit: "cover" }} />
                    : <div style={{ width: "44px", height: "44px", borderRadius: "8px", background: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px" }}>🥬</div>}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                      <div style={{ fontWeight: 600, color: "#111827", fontSize: "13.5px", overflowWrap: "anywhere" }}>
                        {l.product.name}
                        {l.product.quantityLabel && <div style={{ fontSize: "11.5px", color: "#9ca3af", fontWeight: 400 }}>{l.product.quantityLabel}</div>}
                        {l.product.stock === 0 && <div><span className="oe-tag" style={{ background: "#fef2f2", color: "#ef4444" }} data-oos>Out of stock on the website</span></div>}
                      </div>
                      <div style={{ fontWeight: 700, color: "#111827", whiteSpace: "nowrap", fontSize: "13.5px" }} aria-label={`Line amount for ${l.product.name}`}>{lineAmount === null ? "—" : rupees(lineAmount)}</div>
                    </div>
                    {confirmRemove === l.key ? (
                      <div className="oe-ctrls" role="alertdialog" aria-label={`Remove ${l.product.name}?`}>
                        <span style={{ fontSize: "13px", color: "#374151" }}>Remove this item?</span>
                        <button type="button" className="oe-btn" style={{ background: "#fef2f2", color: "#ef4444" }} onClick={() => { setLines(ls => ls.filter(x => x.key !== l.key)); setConfirmRemove(null); }} aria-label={`Confirm remove ${l.product.name}`}>Remove</button>
                        <button type="button" className="oe-btn" style={{ background: "#f3f4f6", color: "#374151" }} onClick={() => setConfirmRemove(null)}>Keep</button>
                      </div>
                    ) : (
                      <div className="oe-ctrls">
                        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <button type="button" className="oe-step" onClick={() => step(l.key, -1)} disabled={!qtyError(l.qty) && Number(l.qty) <= 1} aria-label={`Decrease quantity of ${l.product.name}`}>−</button>
                          <input className={`oe-input${qErr ? " err" : ""}`} value={l.qty} inputMode="numeric" style={{ width: "58px", textAlign: "center" }}
                            aria-label={`Quantity of ${l.product.name}`} aria-invalid={!!qErr} onChange={e => updateLine(l.key, { qty: e.target.value })} />
                          <button type="button" className="oe-step" onClick={() => step(l.key, +1)} disabled={!qtyError(l.qty) && Number(l.qty) >= MAX_QTY} aria-label={`Increase quantity of ${l.product.name}`}>+</button>
                        </div>
                        {perKg && (
                          <label style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#6b7280" }}>
                            Weight (kg)
                            <input className={`oe-input${wErr ? " err" : ""}`} value={l.weight} inputMode="decimal" step="0.05" placeholder="e.g. 1.70" style={{ width: "80px" }}
                              aria-label={`Weight in kg of ${l.product.name}`} aria-invalid={!!wErr} onChange={e => updateLine(l.key, { weight: e.target.value })} />
                          </label>
                        )}
                        <span style={{ fontSize: "12px", color: "#6b7280" }}>{rupees(price)}/{rateUnit(l.product)}</span>
                        <button type="button" className="oe-btn" style={{ background: "#fef2f2", color: "#ef4444", marginLeft: "auto", padding: "7px 10px" }}
                          onClick={() => setConfirmRemove(l.key)} aria-label={`Remove ${l.product.name}`}>🗑 Remove</button>
                      </div>
                    )}
                    {qErr && <div className="oe-err" role="alert">Quantity: {qErr}</div>}
                    {wErr && <div className="oe-err" role="alert">Weight: {wErr}</div>}
                    {perKg && lineAmount !== null && (
                      <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }} data-weigh-text>
                        {weighOf(l) !== null ? `${kg(weighOf(l) as number)} kg` : qtyText({ name: l.product.name, quantity: Number(l.qty), price }, l.product)} × ₹{price}/kg = {inr2(lineAmount)}
                      </div>
                    )}
                    {serverErrors[`${l.key}.productId`] && <div className="oe-err" role="alert">{serverErrors[`${l.key}.productId`]}</div>}
                  </div>
                </div>
              );
            })}
            <ProductSearch products={activeProducts} onPick={addProduct} outOfStockLabel="Out of stock on the website" inputId="no-search" />
          </section>
        </div>

        <div className="oe-foot">
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: "3px", fontSize: "13px", color: "#374151", marginBottom: "10px" }} aria-live="polite">
            <span>Subtotal</span><span data-summary="subtotal">{rupees(totals.subtotal)}</span>
            <span>Delivery</span><span data-summary="delivery">{lines.length && totals.deliveryCharge === 0 ? "FREE" : rupees(totals.deliveryCharge)}</span>
            <span style={{ fontWeight: 800, color: "#111827" }}>Total</span><span data-summary="total" style={{ fontWeight: 800, color: "#111827" }}>{rupees(totals.total)}</span>
          </div>
          {error && (
            <div role="alert" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "9px 12px", fontSize: "12.5px", color: "#dc2626", marginBottom: "10px" }} data-form-error>{error}</div>
          )}
          {askDiscard ? (
            <div role="alertdialog" aria-label="Discard this order?" style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: 1, fontSize: "13.5px", fontWeight: 700, color: "#111827" }}>Discard this order?</span>
              <button type="button" className="oe-btn" style={{ background: "#f3f4f6", color: "#374151" }} onClick={() => setAskDiscard(false)} autoFocus>Keep editing</button>
              <button type="button" className="oe-btn" style={{ background: "#fef2f2", color: "#ef4444" }} onClick={() => finish(onClose)}>Discard</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: "10px" }}>
              <button type="button" className="oe-btn" style={{ flex: 1, background: "#f3f4f6", color: "#374151" }} onClick={requestClose}>Cancel</button>
              <button type="button" className="oe-btn" style={{ flex: 2, background: saving ? "#e5e7eb" : "#2d8a4e", color: saving ? "#9ca3af" : "#fff" }} onClick={create} disabled={saving} aria-label="Create order" data-create>
                {saving ? "Creating…" : "Create order"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
