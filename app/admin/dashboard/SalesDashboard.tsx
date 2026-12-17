"use client";
// Admin Dashboard tab: sales report from GET /api/admin/dashboard (all numbers computed on the server).
// Layout (owner's spec, 05-12 + 06-12-2026): filter bar → "Filtered by" bar → insights → KPI tiles → target →
// sales → products (category key) → customers → operations → data notes. Refreshes when the tab opens,
// with ↻, and every 5 min while visible.
// Everything is connected: tapping a day bar, a status, a category, a product or a customer filters the
// whole dashboard (tap the same thing again to remove it). Product and category never both.
import { useCallback, useEffect, useRef, useState } from "react";
import { PRESETS, ALL_CITIES, DEFAULT_FILTERS, filterQuery, indiaToday, rangeText, dayText, weekdayDayText, inr, inrCompact, num, agoText, errorText, type DashFilters, type DashData, type Packing, type Side, type OrderRowData } from "./periods";
import { ColumnChart, BarList, StatusDonut, QTY, QTY_SOFT, INK, INK2, INK3 } from "./charts";
import KpiOrders, { OrderRows } from "./KpiOrders";
import { categoryColor, categorySlot } from "./categoryColors";
import CustomerCard from "./CustomerCard";
import CustomerName, { nameSearchText, nameText } from "../CustomerName";
import { useStoreInfo } from "../../lib/storeInfo";

const REFRESH_MS = 5 * 60 * 1000;
const INSIGHT_ICON: Record<string, string> = { busiestDay: "📅", topProduct: "🏆", drop: "📉", rise: "📈", winBack: "👋" };
const CARD: React.CSSProperties = { background: "#fff", borderRadius: 14, padding: "1.2rem", boxShadow: "0 2px 12px rgba(0,0,0,.05)", border: "1px solid #f1f5f9", minWidth: 0, boxSizing: "border-box" };
const H2: React.CSSProperties = { fontSize: 15, fontWeight: 800, color: INK, margin: "1.6rem 0 .7rem" };
const H3: React.CSSProperties = { margin: "0 0 .8rem", fontSize: 14, fontWeight: 700, color: INK };
const CHIP = (on: boolean): React.CSSProperties => ({ padding: "7px 12px", borderRadius: 999, border: `1.5px solid ${on ? QTY : "#e5e7eb"}`, background: on ? "#f0fdf4" : "#fff", color: on ? "#166534" : INK2, fontWeight: 600, fontSize: 13, cursor: "pointer", whiteSpace: "nowrap" });
const LINK_BTN: React.CSSProperties = { border: "none", background: "none", padding: 0, color: "#166534", fontWeight: 700, fontSize: 12.5, cursor: "pointer", textDecoration: "underline" };

// ⓘ texts in plain words (owner, 06-12-2026); the aov "Good" line names Store Info's free-delivery amount
const KPI_INFO: Record<string, { what: string; how: string; good: string }> = {
  revenue: { what: "The money from orders in this period.", how: "We add up the orders (by the day they were ordered). Cancelled orders and delivery fees are not counted. If a product or category is picked, only that part of each order counts.", good: "It grows week by week." },
  orders: { what: "How many orders came in.", how: "Every order in this period, except cancelled ones.", good: "Steady or growing." },
  aov: { what: "How much one order is worth on average.", how: "Revenue ÷ number of orders.", good: "Higher means bigger baskets." },
  customers: { what: "How many different people ordered.", how: "One mobile number = one person. “First-time” = their very first order with us is in this period.", good: "Some first-time customers every week, and regulars keep ordering." },
  repeat: { what: "Of the people who ordered in this period, how many had ordered from us before.", how: "Repeat customers ÷ all customers. Example: 6 of 10 had ordered before = 60%.", good: "Higher is better. Above about 60% means people keep coming back." },
};
const LIST_H = 250; // every scroll list on the dashboard has this height (px)

function InfoButton({ id, open, onToggle }: { id: string; open: boolean; onToggle: (id: string | null) => void }) {
  const info = KPI_INFO[id];
  const free = useStoreInfo().freeDeliveryFrom;
  const good = id === "aov" && free ? `Higher means bigger baskets (₹${free}+ gets free delivery).` : info.good;
  return (
    <span style={{ position: "relative" }}>
      <button type="button" aria-label="What this means" aria-expanded={open}
        onClick={e => { e.stopPropagation(); onToggle(open ? null : id); }}
        style={{ border: "none", background: "none", color: INK3, fontSize: 15, cursor: "pointer", padding: "0 2px", lineHeight: 1 }}>ⓘ</button>
      {open && (
        <span role="note" onClick={e => e.stopPropagation()}
          style={{ position: "absolute", right: -6, top: 22, zIndex: 20, width: 250, maxWidth: "80vw", background: "#111827", color: "#fff", borderRadius: 10, padding: "10px 12px", fontSize: 12, lineHeight: 1.5, textAlign: "left", fontWeight: 400, boxShadow: "0 8px 22px rgba(0,0,0,.2)", cursor: "default" }}>
          <b>What:</b> {info.what}<br /><b>How:</b> {info.how}<br /><b>Good:</b> {good}
        </span>
      )}
    </span>
  );
}

/** Prints the WHOLE packing list (every product), whatever the screen shows. */
function printPacking(p: Packing, cityLabel: string) {
  const esc = (s: string) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  const rows = p.rows.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${esc(r.qtyText)}</td><td class="n">${r.orders}</td></tr>`).join("");
  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Packing list ${esc(p.date)}</title><style>
    body{font-family:system-ui,Segoe UI,Arial,sans-serif;margin:24px;color:#111}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 14px;color:#444;font-size:13px}
    table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:7px 6px;border-bottom:1px solid #ddd;text-align:left}th{font-size:12px;color:#555;text-transform:uppercase}
    .n{text-align:right;white-space:nowrap}@media print{button{display:none}}</style></head><body translate="no">
    <h1>Packing list · ${esc(weekdayDayText(p.date))}</h1><p>${p.orders} order${p.orders === 1 ? "" : "s"} (pending, confirmed, out for delivery) · ${esc(cityLabel)}</p>
    <table><thead><tr><th>Product</th><th class="n">Total quantity</th><th class="n">Orders</th></tr></thead><tbody>${rows || `<tr><td colspan="3">No orders</td></tr>`}</tbody></table>
    <p style="margin-top:14px">Printed ${esc(new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }))}</p>
    <button onclick="window.print()">Print</button></body></html>`);
  w.document.close(); w.focus(); w.print();
}

export default function SalesDashboard({ apiBase, token, onUnauthorized, statusColors, statusLabels, onOpenSettings, onOpenOrder, onNameSaved }: {
  apiBase: string; token: string; onUnauthorized: () => void;
  statusColors: Record<string, string>; statusLabels: Record<string, string>; onOpenSettings: () => void;
  onOpenOrder: (o: { id: string; orderNumber: string }) => void;
  onNameSaved?: () => void; // a customer's English name was corrected on the customer card
}) {
  const [f, setF] = useState<DashFilters>(DEFAULT_FILTERS);
  const [draft, setDraft] = useState({ from: "", to: "" });
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [info, setInfo] = useState<string | null>(null);
  const [kpiOpen, setKpiOpen] = useState<string | null>(null);
  const [cust, setCust] = useState<{ key: string; name: string } | null>(null);
  const [allWinBack, setAllWinBack] = useState(false);
  const [custKind, setCustKind] = useState<"all" | "repeat" | "new">("all");
  const winBackRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null), slotRef = useRef<HTMLDivElement>(null), barRef = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState<{ top: number; left: number; width: number; h: number } | null>(null);
  const headers = useCallback(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const query = filterQuery(f);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true); setErr("");
    try {
      const r = await fetch(`${apiBase}/api/admin/dashboard?${query}`, { headers: headers() });
      if (r.status === 401) { onUnauthorized(); return; }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || `Server error (${r.status})`);
      if (id === reqId.current) setData(d);
    } catch (e) {
      if (id === reqId.current) setErr(errorText(e, "Could not load the dashboard"));
    } finally {
      if (id === reqId.current) { setLoading(false); setNow(Date.now()); }
    }
  }, [apiBase, query, headers, onUnauthorized]);

  useEffect(() => { load(); }, [load]);
  // every 5 minutes while the page is visible; on coming back after 5+ minutes; "Updated x min ago" ticks
  const lastLoaded = data?.generatedAt ? Date.parse(data.generatedAt) : 0;
  useEffect(() => {
    const tick = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === "visible" && lastLoaded && Date.now() - lastLoaded >= REFRESH_MS) load();
    }, 30_000);
    const onVis = () => { if (document.visibilityState === "visible" && lastLoaded && Date.now() - lastLoaded >= REFRESH_MS) load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(tick); document.removeEventListener("visibilitychange", onVis); };
  }, [load, lastLoaded]);
  useEffect(() => { if (!info) return; const close = () => setInfo(null); window.addEventListener("click", close); return () => window.removeEventListener("click", close); }, [info]);

  // A new period drops the day filter (that day may be outside it).
  const setPreset = (preset: DashFilters["preset"]) => setF(x => ({ ...x, preset, day: null }));
  const applyCustom = (from: string, to: string) => {
    setDraft({ from, to });
    if (from && to && from <= to) setF(x => ({ ...x, preset: "custom", from, to, day: null }));
  };
  // Click filters: tap = on, tap the same again = off. Product and category clear each other.
  const toggleProduct = (id: string, name: string) => { if (/^[0-9a-f]{24}$/i.test(id)) setF(x => ({ ...x, product: x.product?.id === id ? null : { id, name }, category: null })); };
  const toggleCategory = (key: string, label: string) => setF(x => ({ ...x, category: x.category?.key === key ? null : { key, label }, product: null }));
  const toggleDay = (from: string, to: string) => setF(x => ({ ...x, day: x.day?.from === from && x.day?.to === to ? null : { from, to } }));
  const toggleStatus = (s: string) => setF(x => ({ ...x, status: x.status === s ? null : s }));
  const toggleCustomer = (key: string, name: string, nameEnglish?: string) => setF(x => ({ ...x, customer: x.customer?.key === key ? null : { key, name, nameEnglish } }));
  const clearAll = () => setF(x => ({ ...x, city: "all", product: null, category: null, day: null, status: null, customer: null }));
  const openCust = (key: string, name: string) => setCust({ key, name });
  const openOrder = (o: OrderRowData) => onOpenOrder({ id: o.id, orderNumber: o.orderNumber });
  const today = indiaToday();
  const cityOpts = [ALL_CITIES, ...(data?.cities ?? [])]; // the server's list (backend config/cities.ts) + Other
  const cityLabel = cityOpts.find(c => c.key === f.city)?.label || ALL_CITIES.label;
  const catLabel = (key: string) => data?.categories.find(c => c.key === key)?.label || key || "No category";

  const d = data;
  const weekly = d?.series.granularity === "week";
  const statusLabel = (s: string) => statusLabels[s] || s;

  // "Filtered by" chips: every active filter except the period, each removable
  const chips: { key: string; text: string; clear: () => void; extra?: React.ReactNode }[] = [];
  if (f.city !== "all") chips.push({ key: "city", text: `City: ${cityLabel}`, clear: () => setF(x => ({ ...x, city: "all" })) });
  if (f.day) chips.push({ key: "day", text: f.day.from === f.day.to ? `Day: ${weekdayDayText(f.day.from)}` : `Week: ${rangeText(f.day.from, f.day.to)}`, clear: () => setF(x => ({ ...x, day: null })) });
  if (f.status) chips.push({ key: "status", text: `Status: ${statusLabel(f.status)}`, clear: () => setF(x => ({ ...x, status: null })) });
  if (f.category) chips.push({ key: "category", text: `Category: ${f.category.label}`, clear: () => setF(x => ({ ...x, category: null })) });
  if (f.product) chips.push({ key: "product", text: `Product: ${f.product.name}`, clear: () => setF(x => ({ ...x, product: null })) });
  if (f.customer) {
    const c = f.customer;
    chips.push({ key: "customer", text: `Customer: ${nameText(c.name, c.nameEnglish)}`, clear: () => setF(x => ({ ...x, customer: null })),
      extra: <button type="button" style={{ ...LINK_BTN, fontSize: 12, marginRight: 2 }} onClick={() => openCust(c.key, c.name)}>details</button> });
  }

  // "Filtered by" stays in view while scrolling. CSS sticky can't work here (the admin <main> has
  // overflow:auto but the window scrolls), so the bar is pinned with position:fixed once its slot leaves
  // the top — below the phone's sticky top bar (AdminMobileMenu) when that is showing.
  const hasChips = chips.length > 0;
  useEffect(() => {
    if (!hasChips) { setPin(null); return; }
    const place = () => {
      const slot = slotRef.current, root = rootRef.current, bar = barRef.current;
      if (!slot || !root || !bar) return;
      const nav = document.querySelector("[data-admin-mobile-bar]");
      const navR = nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect() : null;
      const top = navR && navR.bottom > 0 ? Math.round(navR.bottom) : 0;
      const sr = slot.getBoundingClientRect(), rr = root.getBoundingClientRect();
      setPin(sr.top < top ? { top, left: Math.round(rr.left), width: Math.round(rr.width), h: bar.offsetHeight } : null);
    };
    place();
    window.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, { capture: true }); window.removeEventListener("resize", place); };
  }, [hasChips]);

  const tile = (id: string, label: string, value: string, extra?: React.ReactNode, kpi = id) => (
    <div key={id} role="button" tabIndex={0} onClick={() => setKpiOpen(kpi)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setKpiOpen(kpi); } }}
      style={{ ...CARD, padding: "1rem", cursor: "pointer", position: "relative" }} aria-label={`${label}: ${value}. Show the list`}>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span style={{ flex: 1, fontSize: 12.5, color: INK3, fontWeight: 600 }}>{label}</span>
        <InfoButton id={id} open={info === id} onToggle={setInfo} />
      </div>
      <div className="notranslate" translate="no" style={{ fontSize: 22, fontWeight: 800, color: INK, marginTop: 4, lineHeight: 1.2 }}>{value}</div>
      {extra}
    </div>
  );

  const repeatN = d ? d.customers.filter(c => !c.isNew).length : 0, newN = d ? d.customers.length - repeatN : 0;
  const custRows = d ? d.customers.filter(c => custKind === "all" || (custKind === "new" ? c.isNew : !c.isNew)) : [];
  const productRow = (p: DashData["products"]["byQuantity"][number], valueText: string, value: number, extraTip: React.ReactNode) => ({
    id: p.id, name: p.name, value, valueText, color: categoryColor(p.category), search: `${p.name} ${catLabel(p.category)}`,
    tip: <><b style={{ color: INK }}>{p.name}</b> · <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: categoryColor(p.category), marginRight: 4 }} />{catLabel(p.category)} · {extraTip}</>,
    onClick: p.isProduct ? () => toggleProduct(p.id, p.name) : undefined,
  });
  const keyCats = d ? [...d.categories].sort((a, b) => categorySlot(a.key) - categorySlot(b.key)) : [];
  const SUB: React.CSSProperties = { fontWeight: 500, color: INK3, fontSize: 12 };

  return (
    <div className="qfd" ref={rootRef}>
      <style>{`
        .qfd-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
        .qfd-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:stretch}
        .qfd-21{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:14px}
        .qfd-field{padding:7px 10px;border-radius:9px;border:1.5px solid #e5e7eb;font-size:13.5px;background:#fff;color:#111827;min-width:0;box-sizing:border-box}
        .qfd-scroll{scrollbar-width:thin}
        .qfd-chips{flex:1 1 0;min-height:64px;overflow-y:auto;align-content:flex-start}
        @media (max-width:1180px){.qfd-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.qfd-21{grid-template-columns:minmax(0,1fr)}}
        @media (max-width:760px){.qfd-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.qfd-2{grid-template-columns:minmax(0,1fr)}.qfd-chips{flex:none;max-height:180px}}
        @media (max-width:760px),(pointer:coarse){.qfd-field{font-size:16px}}
      `}</style>

      {/* ── Title + refresh ── */}
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <div style={{ flex: 1, minWidth: 180 }}>
          <h1 style={{ fontSize: "1.6rem", fontWeight: 800, color: INK, margin: "0 0 2px" }}>Dashboard</h1>
          <p style={{ color: INK3, fontSize: 13, margin: 0 }} className="notranslate" translate="no">
            {d ? `${rangeText(d.period.from, d.period.to)} · ${cityLabel}` : "Sales at QualiFresh"}
          </p>
        </div>
        <span style={{ fontSize: 12, color: INK3 }} aria-live="polite">{loading ? "Updating…" : agoText(d?.generatedAt ?? null, now)}</span>
        <button type="button" onClick={load} disabled={loading} aria-label="Refresh" title="Refresh"
          style={{ border: "1.5px solid #e5e7eb", background: "#fff", borderRadius: 9, width: 36, height: 36, fontSize: 17, cursor: loading ? "wait" : "pointer", color: INK2 }}>↻</button>
      </div>

      {/* ── Filter bar ── */}
      <div style={{ ...CARD, padding: ".8rem", display: "flex", flexDirection: "column", gap: 10, marginBottom: 10 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {PRESETS.map(p => <button key={p.key} type="button" onClick={() => setPreset(p.key)} style={CHIP(f.preset === p.key)} aria-pressed={f.preset === p.key}>{p.label}</button>)}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <label style={{ fontSize: 12.5, color: INK3, display: "flex", alignItems: "center", gap: 6 }}>From
            <input type="date" className="qfd-field" value={f.preset === "custom" ? f.from : draft.from} max={today} onChange={e => applyCustom(e.target.value, f.preset === "custom" ? f.to : draft.to)} /></label>
          <label style={{ fontSize: 12.5, color: INK3, display: "flex", alignItems: "center", gap: 6 }}>To
            <input type="date" className="qfd-field" value={f.preset === "custom" ? f.to : draft.to} max={today} onChange={e => applyCustom(f.preset === "custom" ? f.from : draft.from, e.target.value)} /></label>
          <select className="qfd-field" value={f.city} onChange={e => setF(x => ({ ...x, city: e.target.value }))} aria-label="City">
            {cityOpts.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </div>
        {draft.from && draft.to && draft.from > draft.to && f.preset !== "custom" && <span style={{ fontSize: 12.5, color: "#b91c1c" }}>From must be on or before To.</span>}
        <span style={{ fontSize: 11.5, color: INK3 }}>Dates are India time. City “Other” = any city not in the list (Pune and Mumbai include their suburbs and spellings, e.g. “Pune 411001”, “Powai”). Tap a bar, status, category, product or customer to filter everything; tap it again to remove.</span>
      </div>

      {/* ── Filtered by (pinned to the top while scrolling) ── */}
      {hasChips && (
        <div ref={slotRef} style={{ minHeight: pin ? pin.h : undefined, marginBottom: 12 }}>
        <div ref={barRef} role="region" aria-label="Active filters" style={{ ...(pin ? { position: "fixed", top: pin.top, left: pin.left, width: pin.width, boxSizing: "border-box" } : {}),
          zIndex: 150, background: "#ecfdf3", border: `1.5px solid ${QTY}`, borderRadius: 12, padding: "7px 10px",
          display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, boxShadow: "0 4px 12px rgba(0,0,0,.08)" }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: "#166534" }}>Filtered by:</span>
          {chips.map(c => (
            <span key={c.key} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "#fff", border: "1px solid #bbf7d0", color: INK, borderRadius: 999, padding: "3px 4px 3px 10px", fontSize: 12.5, fontWeight: 600, maxWidth: "100%", boxSizing: "border-box" }}>
              <span className="notranslate" translate="no" style={{ overflowWrap: "anywhere" }}>{c.text}</span>
              {c.extra}
              <button type="button" aria-label={`Remove ${c.text}`} onClick={c.clear}
                style={{ border: "none", background: "#dcfce7", borderRadius: 999, width: 24, height: 24, cursor: "pointer", color: "#166534", fontSize: 13, lineHeight: 1, flexShrink: 0 }}>✕</button>
            </span>
          ))}
          <button type="button" onClick={clearAll} style={{ ...LINK_BTN, marginLeft: "auto" }}>Clear all</button>
          {f.status === "cancelled" && <span style={{ flexBasis: "100%", fontSize: 11.5, color: INK2 }}>Cancelled orders never count in revenue, orders or customers, so those show 0. The order lists still show them.</span>}
        </div>
        </div>
      )}

      {err && <div style={{ ...CARD, borderColor: "#fecaca", color: "#b91c1c", fontSize: 13, marginBottom: 14 }}>Could not load the dashboard: {err} <button type="button" onClick={load} style={LINK_BTN}>Try again</button></div>}
      {!d && !err && <p style={{ color: INK3, fontSize: 13 }}>Loading the dashboard…</p>}

      {d && (
        <div style={{ opacity: loading ? 0.6 : 1, transition: "opacity .2s" }}>
          {/* ── Insights ── */}
          {d.insights.length > 0 && (
            <div style={{ ...CARD, marginBottom: 14 }}>
              <h3 style={H3}>Insights</h3>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
                {d.insights.map(i => (
                  <li key={i.kind} style={{ display: "flex", gap: 8, fontSize: 13.5, color: INK, lineHeight: 1.45 }}>
                    <span aria-hidden>{INSIGHT_ICON[i.kind] || "•"}</span>
                    <span style={{ flex: 1 }}>{i.text}{" "}
                      {i.productId && /^[0-9a-f]{24}$/i.test(i.productId) && f.product?.id !== i.productId && <button type="button" style={LINK_BTN} onClick={() => toggleProduct(i.productId ?? "", i.productName || "Product")}>Filter</button>}
                      {i.kind === "winBack" && <button type="button" style={LINK_BTN} onClick={() => winBackRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>See list</button>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* ── KPI tiles (no comparison lines: owner, 06-12) ── */}
          <div className="qfd-kpis">
            {tile("revenue", "Revenue", inr(d.kpis.revenue.value))}
            {tile("orders", "Orders", num(d.kpis.orders.value))}
            {tile("aov", "Avg order value", d.kpis.orders.value ? inr(Math.round(d.kpis.aov.value)) : "—")}
            {tile("customers", "Customers", num(d.kpis.customers.value),
              <div style={{ fontSize: 12, color: INK2, marginTop: 2 }}>{d.kpis.customers.new} first-time <button type="button" style={{ ...LINK_BTN, fontSize: 11.5 }} onClick={e => { e.stopPropagation(); setKpiOpen("new"); }}>list</button></div>)}
            {tile("repeat", "Repeat rate", d.kpis.repeatRate.value === null ? "—" : `${Math.round(d.kpis.repeatRate.value)}%`,
              <div style={{ fontSize: 12, color: INK2, marginTop: 2 }}>{d.kpis.repeatRate.returning} repeat customer{d.kpis.repeatRate.returning === 1 ? "" : "s"}</div>)}
          </div>
          {d.fewOrders && <p style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", borderRadius: 8, padding: "6px 10px", margin: "10px 0 0" }}>Few orders here ({d.kpis.orders.value}), so the percentages can swing a lot.</p>}

          {/* ── Target ── */}
          <div style={{ ...CARD, marginTop: 14 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
              <h3 style={{ ...H3, margin: 0, flex: 1 }}>Monthly target · {d.target.monthLabel}</h3>
              <span style={{ fontSize: 11.5, color: INK3 }}>This calendar month, all cities, no filters</span>
            </div>
            {d.target.target ? (
              <>
                <div className="notranslate" translate="no" style={{ fontSize: 14, color: INK, margin: "8px 0" }}>
                  <b>{inr(d.target.revenue)}</b> of {inr(d.target.target)} ({Math.round(d.target.pct ?? 0)}%) · {d.target.daysLeft} day{d.target.daysLeft === 1 ? "" : "s"} left
                  {(d.target.needPerDay ?? 0) > 0 ? <> · need <b>{inr(Math.ceil(d.target.needPerDay ?? 0))}/day</b></> : <> · <b>target reached</b> 🎉</>}
                </div>
                <div role="progressbar" aria-valuenow={Math.round(d.target.pct ?? 0)} aria-valuemin={0} aria-valuemax={100} aria-label="Monthly target progress"
                  style={{ height: 12, background: "#f1f5f9", borderRadius: 6, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.min(100, d.target.pct ?? 0)}%`, background: QTY, borderRadius: "0 4px 4px 0" }} />
                </div>
              </>
            ) : (
              <p style={{ fontSize: 13, color: INK3, margin: "8px 0 0" }}>{inr(d.target.revenue)} so far this month. No target set — <button type="button" style={LINK_BTN} onClick={onOpenSettings}>set one in Settings</button>.</p>
            )}
          </div>

          {/* ── Sales ── */}
          <h2 style={H2}>Sales</h2>
          <div className="qfd-21">
            <div style={CARD}>
              <h3 style={H3}>Revenue by {weekly ? "week" : "day"} <span style={SUB}>· {weekly ? "weeks start Monday · " : ""}tap a bar to filter</span></h3>
              <ColumnChart label={`Revenue by ${weekly ? "week" : "day"}`} format={inrCompact}
                selected={f.day ? d.series.points.findIndex(p => p.from === f.day?.from && p.to === f.day?.to) : null}
                onSelect={i => { const p = d.series.points[i]; if (p) toggleDay(p.from, p.to); }}
                points={d.series.points.map(p => {
                  const when = weekly ? rangeText(p.from, p.to) : weekdayDayText(p.from);
                  return {
                    label: dayText(p.from).replace(/ \d{4}$/, ""), value: p.revenue,
                    aria: `${when}: ${inr(p.revenue)}, ${p.orders} orders. Filter to this ${weekly ? "week" : "day"}`,
                    tip: <><b>{when}</b><br />{inr(p.revenue)} · {p.orders} order{p.orders === 1 ? "" : "s"}</>,
                  };
                })} />
            </div>
            <div style={CARD}>
              <h3 style={H3}>Order status <span style={SUB}>· tap to filter</span></h3>
              <StatusDonut total={d.statuses.reduce((s, x) => s + x.count, 0)} selected={f.status} onSelect={toggleStatus}
                items={d.statuses.map(s => ({ key: s.status, label: statusLabel(s.status), count: s.count, color: statusColors[s.status] || "#9ca3af" }))} />
              <p style={{ fontSize: 11.5, color: INK3, margin: "8px 0 0" }}>Includes cancelled orders.</p>
            </div>
          </div>

          {/* ── Products ── */}
          <h2 style={H2}>Products <span style={SUB}>· tap a category or product to filter everything</span></h2>
          {keyCats.length > 0 && (
            <div role="group" aria-label="Category colours (tap to filter)" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
              {keyCats.map(c => {
                const on = f.category?.key === c.key, faded = !!f.category && !on;
                return (
                  <button key={c.key} type="button" onClick={() => toggleCategory(c.key, c.label)} aria-pressed={on} title={`${c.label}: ${inr(c.revenue)}`}
                    style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 10px", borderRadius: 999, border: `1.5px solid ${on ? INK : "#e5e7eb"}`, background: on ? "#f3f4f6" : "#fff",
                      color: INK2, fontSize: 12.5, fontWeight: on ? 700 : 500, cursor: "pointer", opacity: faded ? 0.55 : 1 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: categoryColor(c.key), flexShrink: 0 }} />
                    {c.label}
                  </button>
                );
              })}
            </div>
          )}
          <div className="qfd-2">
            <div style={CARD}>
              <h3 style={H3}>Quantity sold <span style={SUB}>· {d.products.byQuantity.length} product{d.products.byQuantity.length === 1 ? "" : "s"}</span></h3>
              <BarList searchLabel="Search products (quantity sold)" height={LIST_H} selectedId={f.product?.id ?? null}
                rows={d.products.byQuantity.map(p => productRow(p, `${num(p.quantity)}${p.unit ? " " + p.unit : ""}`, p.quantity, <>{p.qtyText} · {inr(p.revenue)} · {p.orders} orders</>))} />
            </div>
            <div style={CARD}>
              <h3 style={H3}>Revenue by product <span style={SUB}>· {d.products.byRevenue.length} product{d.products.byRevenue.length === 1 ? "" : "s"}</span></h3>
              <BarList searchLabel="Search products (revenue)" height={LIST_H} selectedId={f.product?.id ?? null}
                rows={d.products.byRevenue.map(p => productRow(p, inr(p.revenue), p.revenue, <>{inr(p.revenue)} ({Math.round(p.sharePct)}% of revenue) · {p.qtyText} · {p.orders} orders</>))} />
            </div>
          </div>

          {/* ── Customers ── */}
          <h2 style={H2}>Customers</h2>
          <div className="qfd-2">
            <div style={CARD}>
              <h3 style={H3}>Revenue by customer <span style={SUB}>· tap to filter</span></h3>
              <BarList searchLabel="Search customers" height={LIST_H} selectedId={f.customer?.key ?? null}
                emptyText={custKind === "all" ? "No customers in this period" : `No ${custKind === "new" ? "first-time" : "repeat"} customers in this period`}
                toolbar={
                  <div role="group" aria-label="Which customers" style={{ display: "inline-flex", border: "1.5px solid #e5e7eb", borderRadius: 9, overflow: "hidden", flexShrink: 0 }}>
                    {([["all", "All", d.customers.length], ["repeat", "Repeat", repeatN], ["new", "First-time", newN]] as const).map(([k, label, n]) => (
                      <button key={k} type="button" onClick={() => setCustKind(k)} aria-pressed={custKind === k}
                        style={{ border: "none", borderLeft: k === "all" ? "none" : "1.5px solid #e5e7eb", padding: "6px 9px", fontSize: 12.5, fontWeight: 600, cursor: "pointer",
                          background: custKind === k ? "#f0fdf4" : "#fff", color: custKind === k ? "#166534" : INK2, whiteSpace: "nowrap" }}>{label} <span style={{ color: INK3, fontWeight: 500 }}>{n}</span></button>
                    ))}
                  </div>
                }
                rows={custRows.map(c => ({
                  id: c.key, name: c.name, label: <CustomerName name={c.name} english={c.nameEnglish} />,
                  value: c.revenue, valueText: inr(c.revenue), color: QTY, search: `${nameSearchText(c.name, c.nameEnglish)} ${c.city}`,
                  badge: c.isNew ? <span style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 700, color: "#166534", background: "#dcfce7", borderRadius: 6, padding: "1px 6px" }}>First-time</span> : undefined,
                  sub: <>{c.orders} order{c.orders === 1 ? "" : "s"} in period · {c.ordersEver} ever{c.city ? ` · ${c.city}` : ""}{c.firstOrder ? ` · since ${dayText(c.firstOrder)}` : ""}</>,
                  tip: <><b style={{ color: INK }}>{nameText(c.name, c.nameEnglish)}</b>{c.isNew ? " · first-time" : " · repeat"} · {c.orders} order{c.orders === 1 ? "" : "s"} · {inr(c.revenue)}</>,
                  onClick: () => toggleCustomer(c.key, c.name, c.nameEnglish),
                }))} />
            </div>
            <div style={{ ...CARD, display: "flex", flexDirection: "column" }}>
                <h3 style={H3}>First-time vs repeat customers</h3>
                {(() => {
                  const n = d.newVsReturning.new, r = d.newVsReturning.returning, tot = n.customers + r.customers;
                  if (!tot) return <p style={{ color: INK3, fontSize: 13, margin: 0 }}>No customers in this period</p>;
                  const rev = n.revenue + r.revenue;
                  const avg = (v: Side) => (v.customers ? inr(Math.round(v.revenue / v.customers)) : "—");
                  const firstTimers = d.customers.filter(c => c.isNew); // ignores the customer filter, like the list on the left
                  const stat = (label: string, value: React.ReactNode) => (
                    <div style={{ display: "flex", gap: 8, justifyContent: "space-between", fontSize: 12.5, padding: "5px 0", borderTop: "1px solid #f1f5f9" }}>
                      <span style={{ color: INK2 }}>{label}</span><span className="notranslate" translate="no" style={{ color: INK, fontWeight: 700, textAlign: "right" }}>{value}</span>
                    </div>
                  );
                  return (
                    <>
                      <div style={{ display: "flex", height: 14, gap: 2, marginBottom: 8 }} aria-hidden>
                        {r.customers > 0 && <div style={{ flex: r.customers, background: QTY, borderRadius: n.customers ? "4px 0 0 4px" : 4 }} />}
                        {n.customers > 0 && <div style={{ flex: n.customers, background: QTY_SOFT, borderRadius: r.customers ? "0 4px 4px 0" : 4 }} />}
                      </div>
                      {([["Repeat customers", r, QTY, "repeat"], ["First-time customers", n, QTY_SOFT, "new"]] as [string, Side, string, string][]).map(([label, v, color, kp]) => (
                        <button key={label} type="button" onClick={() => setKpiOpen(kp)} style={{ display: "flex", alignItems: "center", gap: "2px 8px", width: "100%", border: "none", background: "none", padding: "4px 0", cursor: "pointer", font: "inherit", textAlign: "left", flexWrap: "wrap" }}>
                          <span style={{ width: 10, height: 10, borderRadius: 3, background: color, flexShrink: 0 }} />
                          <span style={{ flex: 1, fontSize: 13, color: INK, minWidth: 150 }}>{label}: <b>{v.customers}</b> ({Math.round((v.customers / tot) * 100)}%)</span>
                          <span style={{ fontSize: 12.5, color: INK2 }}>{v.orders} orders · {inr(v.revenue)}</span>
                        </button>
                      ))}
                      <div style={{ marginTop: 8 }}>
                        {stat("Revenue from repeat customers", rev > 0 ? `${Math.round((r.revenue / rev) * 100)}%` : "—")}
                        {stat("Orders per repeat customer", r.customers ? (r.orders / r.customers).toFixed(1) : "—")}
                        {stat("Avg spend per customer", <>repeat {avg(r)} · first-time {avg(n)}</>)}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: INK2, margin: "10px 0 6px" }}>
                        First-time customers this period <span style={{ fontWeight: 500, color: INK3 }}>· {firstTimers.length} · tap to filter</span>
                      </div>
                      {/* takes the rest of the card's height (scrolls if longer); same height as the list on the left */}
                      <div className="qfd-chips qfd-scroll">
                        {firstTimers.length === 0 ? <span style={{ fontSize: 12.5, color: INK3 }}>None in this period.</span>
                          : firstTimers.map(c => {
                            const on = f.customer?.key === c.key;
                            return (
                              <button key={c.key} type="button" onClick={() => toggleCustomer(c.key, c.name, c.nameEnglish)} aria-pressed={on} title={`${nameText(c.name, c.nameEnglish)} · ${c.city} · ${inr(c.revenue)}`}
                                style={{ border: `1.5px solid ${on ? INK : "#e5e7eb"}`, background: on ? "#f3f4f6" : "#fff", borderRadius: 999, padding: "4px 10px", fontSize: 12.5, fontWeight: on ? 700 : 500, color: INK, cursor: "pointer", margin: "0 6px 6px 0", maxWidth: "100%", overflowWrap: "anywhere", textAlign: "left" }}>
                                <CustomerName name={c.name} english={c.nameEnglish} style={{ fontWeight: on ? 700 : 600 }} /> <span className="notranslate" translate="no" style={{ color: INK3, fontWeight: 500 }}>{inr(c.revenue)}</span>
                              </button>
                            );
                          })}
                      </div>
                    </>
                  );
                })()}
            </div>
          </div>
          {/* Row 2: win-back, full width (one small line when empty) */}
              <div ref={winBackRef} style={{ scrollMarginTop: 80, marginTop: 14 }}>
                {d.winBack.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: INK3, margin: 0, padding: "0 4px" }}>
                    <b style={{ color: INK2 }}>Customers to win back:</b> none. No regulars (3+ orders) have gone 21 days without ordering. 👍
                  </p>
                ) : (
                  <div style={CARD}>
                    <h3 style={H3}>Customers to win back <span style={SUB}>· 3+ orders, none in 21 days{f.city !== "all" ? ` · ${cityLabel}` : ""} · tap to filter</span></h3>
                    {(allWinBack ? d.winBack : d.winBack.slice(0, 6)).map(c => {
                      const on = f.customer?.key === c.key;
                      return (
                        <div key={c.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 6px", borderTop: "1px solid #f1f5f9", background: on ? "#f3f4f6" : "transparent", borderRadius: on ? 8 : 0 }}>
                          <button type="button" onClick={() => toggleCustomer(c.key, c.name, c.nameEnglish)} aria-pressed={on} style={{ flex: 1, minWidth: 0, border: "none", background: "none", padding: 0, textAlign: "left", cursor: "pointer", font: "inherit" }}>
                            <div style={{ fontSize: 13, fontWeight: on ? 700 : 600, color: INK, overflowWrap: "anywhere" }}><CustomerName name={c.name} english={c.nameEnglish} />{c.city ? <span style={{ fontWeight: 400, color: INK3 }}> · {c.city}</span> : ""}</div>
                            <div className="notranslate" translate="no" style={{ fontSize: 12, color: INK3 }}>{c.orders} orders · {inr(c.spent)} · last {dayText(c.lastOrder)} ({c.daysSince} days ago){c.usual.length ? ` · usual: ${c.usual.join(", ")}` : ""}</div>
                          </button>
                          {c.nudgeUrl ? <a href={c.nudgeUrl} target="_blank" rel="noopener noreferrer" title={c.nudgeText ?? undefined}
                            style={{ flexShrink: 0, background: "#16a34a", color: "#fff", borderRadius: 8, padding: "7px 12px", fontSize: 12.5, fontWeight: 700, textDecoration: "none" }}>Nudge</a>
                            : <span style={{ fontSize: 11.5, color: INK3 }}>{c.orderedToday ? "ordered today" : "no phone"}</span>}
                        </div>
                      );
                    })}
                    {d.winBack.length > 6 && <button type="button" style={{ ...LINK_BTN, marginTop: 6 }} onClick={() => setAllWinBack(x => !x)}>{allWinBack ? "Show fewer" : `Show all ${d.winBack.length}${d.winBackTotal > d.winBack.length ? ` of ${d.winBackTotal}` : ""}`}</button>}
                    <p style={{ fontSize: 11.5, color: INK3, margin: "8px 0 0" }}>Nudge opens WhatsApp with the message ready; you press Send.</p>
                  </div>
                )}
              </div>

          {/* ── Operations ── */}
          <h2 style={H2}>Operations</h2>
          <div className="qfd-2">
            <div style={CARD}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 className="notranslate" translate="no" style={{ ...H3, margin: 0 }}>
                    Next delivery: {weekdayDayText(d.packing.date)}{d.packing.isToday ? " (today)" : ""} · {d.packing.orders} order{d.packing.orders === 1 ? "" : "s"}
                  </h3>
                  <div style={{ fontSize: 12, color: INK3, marginTop: 2 }}>Packing list · ignores the date filter and the tap filters{f.city !== "all" ? ` · ${cityLabel} only` : " · follows City only"}</div>
                </div>
                <button type="button" onClick={() => printPacking(d.packing, cityLabel)} disabled={!d.packing.orders}
                  style={{ border: "1.5px solid #e5e7eb", background: "#fff", borderRadius: 9, padding: "7px 12px", fontSize: 13, fontWeight: 700, color: INK, cursor: d.packing.orders ? "pointer" : "default", flexShrink: 0 }}>🖨 Print</button>
              </div>
              {d.packing.rows.length === 0 ? <p style={{ color: INK3, fontSize: 13 }}>Nothing to pack yet.</p> : (
                <div className="qfd-scroll" style={{ height: LIST_H, overflowY: "auto", overscrollBehavior: "contain" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead><tr>{["Product", "Total", "Orders"].map((h, i) => <th key={h} style={{ position: "sticky", top: 0, background: "#fff", textAlign: i ? "right" : "left", color: INK3, fontWeight: 600, fontSize: 11.5, padding: i ? "4px 4px 6px 10px" : "4px 0 6px", whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
                    <tbody>{d.packing.rows.map(r => (
                      <tr key={r.id} style={{ borderTop: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "7px 6px 7px 0", color: INK, overflowWrap: "anywhere" }}>{r.name}</td>
                        <td style={{ padding: "7px 0", textAlign: "right", fontWeight: 700, color: INK, whiteSpace: "nowrap" }}>{r.qtyText}</td>
                        <td style={{ padding: "7px 4px 7px 10px", textAlign: "right", color: INK2 }}>{r.orders}</td>
                      </tr>))}
                    </tbody>
                  </table>
                </div>
              )}
              <p style={{ fontSize: 11.5, color: INK3, margin: "8px 0 0" }}>{d.packing.rows.length} product{d.packing.rows.length === 1 ? "" : "s"} · pending, confirmed and out-for-delivery orders for this date. Print prints every product.</p>
            </div>
            <div style={CARD}>
              <h3 style={H3}>Recent orders <span style={SUB}>· latest {d.recentOrders.length} · tap to open in Orders</span></h3>
              {d.recentOrders.length === 0 ? <p style={{ color: INK3, fontSize: 13 }}>No orders here.</p> : (
                <div className="qfd-scroll" style={{ height: LIST_H, overflowY: "auto", overscrollBehavior: "contain", paddingRight: 4 }}>
                  <OrderRows rows={d.recentOrders} onOrder={openOrder} />
                </div>
              )}
            </div>
          </div>

          {/* ── Data notes ── */}
          <div style={{ fontSize: 12, color: INK3, lineHeight: 1.6, margin: "1.4rem 0 .5rem" }}>
            <b>Notes:</b> revenue excludes cancelled orders and delivery fees. Order date = the date the customer ordered (India time).
            One mobile number = one customer. Product bar colours = their category.
            {d.fewOrders && " Few orders here, so percentages can swing."}
          </div>
        </div>
      )}

      {kpiOpen && !cust && <KpiOrders kpi={kpiOpen} query={query} apiBase={apiBase} headers={headers} onClose={() => setKpiOpen(null)} onCustomer={openCust} onUnauthorized={onUnauthorized} />}
      {cust && <CustomerCard customerKey={cust.key} name={cust.name} query={query} apiBase={apiBase} headers={headers} token={token} onClose={() => setCust(null)} onUnauthorized={onUnauthorized}
        onNameSaved={() => { load(); onNameSaved?.(); }} />}
    </div>
  );
}
