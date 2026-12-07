"use client";
// Admin Dashboard tab: sales report from GET /api/admin/dashboard (all numbers computed on the server).
// Layout (owner's spec, 05-12-2026): filter bar → insights → KPI tiles → target bar → sales → products →
// customers → operations → data notes. Refreshes when the tab opens, with ↻, and every 5 min while visible.
import { useCallback, useEffect, useRef, useState } from "react";
import { PRESETS, ALL_CITIES, DEFAULT_FILTERS, filterQuery, indiaToday, rangeText, dayText, weekdayDayText, inr, inrCompact, num, agoText, errorText, type DashFilters, type DashData, type Packing, type Side } from "./periods";
import { ColumnChart, HBarList, StatusDonut, QTY, QTY_SOFT, INK, INK2, INK3 } from "./charts";
import KpiOrders, { CustRows, OrderRows } from "./KpiOrders";
import CustomerCard from "./CustomerCard";
import { siteConfig } from "../../../src/config/site";

const REFRESH_MS = 5 * 60 * 1000;
const INSIGHT_ICON: Record<string, string> = { busiestDay: "📅", topProduct: "🏆", drop: "📉", rise: "📈", winBack: "👋" };
const CARD: React.CSSProperties = { background: "#fff", borderRadius: 14, padding: "1.2rem", boxShadow: "0 2px 12px rgba(0,0,0,.05)", border: "1px solid #f1f5f9", minWidth: 0, boxSizing: "border-box" };
const H2: React.CSSProperties = { fontSize: 15, fontWeight: 800, color: INK, margin: "1.6rem 0 .7rem" };
const H3: React.CSSProperties = { margin: "0 0 .8rem", fontSize: 14, fontWeight: 700, color: INK };
const CHIP = (on: boolean): React.CSSProperties => ({ padding: "7px 12px", borderRadius: 999, border: `1.5px solid ${on ? QTY : "#e5e7eb"}`, background: on ? "#f0fdf4" : "#fff", color: on ? "#166534" : INK2, fontWeight: 600, fontSize: 13, cursor: "pointer", whiteSpace: "nowrap" });
const LINK_BTN: React.CSSProperties = { border: "none", background: "none", padding: 0, color: "#166534", fontWeight: 700, fontSize: 12.5, cursor: "pointer", textDecoration: "underline" };

const FREE_DELIVERY = siteConfig.delivery.freeDeliveryAbove;
const KPI_INFO: Record<string, { what: string; how: string; good: string }> = {
  revenue: { what: "Money from the orders placed in this period.", how: "Sum of order subtotals by order date. Cancelled orders and delivery fees are left out. With a product picked, only that product's lines count (weighed items at their actual weight).", good: "Going up compared with the previous period." },
  orders: { what: "How many orders were placed.", how: "Orders by order date (the date the customer ordered, India time), not counting cancelled ones.", good: "Steady or rising week to week." },
  aov: { what: "The average basket.", how: "Revenue ÷ orders.", good: `Rising means bigger baskets${FREE_DELIVERY ? `; ₹${FREE_DELIVERY}+ gets free delivery` : ""}.` },
  customers: { what: "Different people who ordered in this period.", how: "One mobile number = one customer (guest and account orders with the same number are one person). \"New\" = their first ever order is in this period.", good: "More customers, with some new ones each week." },
  repeat: { what: "How many of this period's customers had ordered before.", how: "Customers who ordered before this period ÷ all customers in this period.", good: "High (above about 60%) means regulars keep coming back. A sudden fall means regulars are slipping — see Customers to win back." },
};

function Delta({ pct, pts, prevText, upGood = true }: { pct?: number | null; pts?: number | null; prevText: string; upGood?: boolean }) {
  const v = pct ?? pts;
  if (v === null || v === undefined) return <div style={{ fontSize: 11.5, color: INK3, marginTop: 4 }}>vs {prevText}: no data</div>;
  const up = v > 0, flat = Math.abs(v) < 0.5;
  const color = flat ? INK3 : up === upGood ? "#15803d" : "#b91c1c";
  return (
    <div className="notranslate" translate="no" style={{ fontSize: 11.5, color: INK3, marginTop: 4 }}>
      <span style={{ color, fontWeight: 700 }}>{flat ? "→" : up ? "↑" : "↓"} {Math.abs(Math.round(v))}{pct !== undefined ? "%" : " pts"}</span> vs {prevText}
    </div>
  );
}

function InfoButton({ id, open, onToggle }: { id: string; open: boolean; onToggle: (id: string | null) => void }) {
  const info = KPI_INFO[id];
  return (
    <span style={{ position: "relative" }}>
      <button type="button" aria-label="What this means" aria-expanded={open}
        onClick={e => { e.stopPropagation(); onToggle(open ? null : id); }}
        style={{ border: "none", background: "none", color: INK3, fontSize: 15, cursor: "pointer", padding: "0 2px", lineHeight: 1 }}>ⓘ</button>
      {open && (
        <span role="note" onClick={e => e.stopPropagation()}
          style={{ position: "absolute", right: -6, top: 22, zIndex: 20, width: 250, maxWidth: "80vw", background: "#111827", color: "#fff", borderRadius: 10, padding: "10px 12px", fontSize: 12, lineHeight: 1.5, textAlign: "left", fontWeight: 400, boxShadow: "0 8px 22px rgba(0,0,0,.2)", cursor: "default" }}>
          <b>What:</b> {info.what}<br /><b>How:</b> {info.how}<br /><b>Good:</b> {info.good}
        </span>
      )}
    </span>
  );
}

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

export default function SalesDashboard({ apiBase, token, onUnauthorized, statusColors, statusLabels, onOpenSettings }: {
  apiBase: string; token: string; onUnauthorized: () => void;
  statusColors: Record<string, string>; statusLabels: Record<string, string>; onOpenSettings: () => void;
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
  const [allRepeat, setAllRepeat] = useState(false);
  const [allPacking, setAllPacking] = useState(false);
  const winBackRef = useRef<HTMLDivElement>(null);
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

  const setPreset = (preset: DashFilters["preset"]) => setF(x => ({ ...x, preset }));
  const applyCustom = (from: string, to: string) => {
    setDraft({ from, to });
    if (from && to && from <= to) setF(x => ({ ...x, preset: "custom", from, to }));
  };
  const pickProduct = (id: string, name: string) => { if (/^[0-9a-f]{24}$/i.test(id)) { setF(x => ({ ...x, product: { id, name } })); window.scrollTo({ top: 0, behavior: "smooth" }); } };
  const openCust = (key: string, name: string) => setCust({ key, name });
  const today = indiaToday();
  const cityOpts = [ALL_CITIES, ...(data?.cities ?? [])]; // the server's list (backend config/cities.ts) + Other
  const cityLabel = cityOpts.find(c => c.key === f.city)?.label || ALL_CITIES.label;

  const d = data;
  const prevText = d ? rangeText(d.previous.from, d.previous.to) : "";
  const productOn = !!f.product;

  const tile = (id: string, label: string, value: string, delta: React.ReactNode, extra?: React.ReactNode, kpi = id) => (
    <div key={id} role="button" tabIndex={0} onClick={() => setKpiOpen(kpi)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setKpiOpen(kpi); } }}
      style={{ ...CARD, padding: "1rem", cursor: "pointer", position: "relative" }} aria-label={`${label}: ${value}. Show the list`}>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span style={{ flex: 1, fontSize: 12.5, color: INK3, fontWeight: 600 }}>{label}</span>
        <InfoButton id={id} open={info === id} onToggle={setInfo} />
      </div>
      <div className="notranslate" translate="no" style={{ fontSize: 22, fontWeight: 800, color: INK, marginTop: 4, lineHeight: 1.2 }}>{value}</div>
      {extra}
      {delta}
    </div>
  );

  return (
    <div className="qfd">
      <style>{`
        .qfd-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
        .qfd-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}
        .qfd-3{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1.2fr);gap:14px}
        .qfd-field{padding:7px 10px;border-radius:9px;border:1.5px solid #e5e7eb;font-size:13.5px;background:#fff;color:#111827;min-width:0}
        @media (max-width:1180px){.qfd-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.qfd-3{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.qfd-3>:first-child{grid-column:1/-1}}
        @media (max-width:760px){.qfd-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.qfd-2,.qfd-3{grid-template-columns:minmax(0,1fr)}.qfd-3>:first-child{grid-column:auto}}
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
      <div style={{ ...CARD, padding: ".8rem", display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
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
          {f.product && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#f0fdf4", border: `1.5px solid ${QTY}`, color: "#166534", borderRadius: 999, padding: "5px 6px 5px 12px", fontSize: 13, fontWeight: 600, maxWidth: "100%" }}>
              <span style={{ overflowWrap: "anywhere" }}>Product: {f.product.name}</span>
              <button type="button" aria-label="Remove product filter" onClick={() => setF(x => ({ ...x, product: null }))}
                style={{ border: "none", background: "#dcfce7", borderRadius: 999, width: 24, height: 24, cursor: "pointer", color: "#166534", fontSize: 15, lineHeight: 1 }}>×</button>
            </span>
          )}
        </div>
        {draft.from && draft.to && draft.from > draft.to && f.preset !== "custom" && <span style={{ fontSize: 12.5, color: "#b91c1c" }}>From must be on or before To.</span>}
        <span style={{ fontSize: 11.5, color: INK3 }}>Dates are India time. City “Other” = any city not in the list (Pune and Mumbai include their suburbs and spellings, e.g. “Pune 411001”, “Powai”).</span>
      </div>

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
                      {i.productId && /^[0-9a-f]{24}$/i.test(i.productId) && <button type="button" style={LINK_BTN} onClick={() => pickProduct(i.productId ?? "", i.productName || "Product")}>Filter</button>}
                      {i.kind === "winBack" && <button type="button" style={LINK_BTN} onClick={() => winBackRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>See list</button>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* ── KPI tiles ── */}
          <div className="qfd-kpis">
            {tile("revenue", "Revenue", inr(d.kpis.revenue.value), <Delta pct={d.kpis.revenue.changePct} prevText={prevText} />)}
            {tile("orders", "Orders", num(d.kpis.orders.value), <Delta pct={d.kpis.orders.changePct} prevText={prevText} />)}
            {tile("aov", "Avg order value", d.kpis.orders.value ? inr(Math.round(d.kpis.aov.value)) : "—", <Delta pct={d.kpis.aov.changePct} prevText={prevText} />)}
            {tile("customers", "Customers", num(d.kpis.customers.value), <Delta pct={d.kpis.customers.changePct} prevText={prevText} />,
              <div style={{ fontSize: 12, color: INK2, marginTop: 2 }}>{d.kpis.customers.new} new <button type="button" style={{ ...LINK_BTN, fontSize: 11.5 }} onClick={e => { e.stopPropagation(); setKpiOpen("new"); }}>list</button></div>)}
            {tile("repeat", "Repeat rate", d.kpis.repeatRate.value === null ? "—" : `${Math.round(d.kpis.repeatRate.value)}%`, <Delta pts={d.kpis.repeatRate.changePts} prevText={prevText} />,
              <div style={{ fontSize: 12, color: INK2, marginTop: 2 }}>{d.kpis.repeatRate.returning} returning</div>)}
          </div>
          {d.fewOrders && <p style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", borderRadius: 8, padding: "6px 10px", margin: "10px 0 0" }}>Few orders in this period ({d.kpis.orders.value}) — the % changes may swing a lot.</p>}

          {/* ── Target ── */}
          <div style={{ ...CARD, marginTop: 14 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
              <h3 style={{ ...H3, margin: 0, flex: 1 }}>Monthly target · {d.target.monthLabel}</h3>
              <span style={{ fontSize: 11.5, color: INK3 }}>This calendar month, all cities</span>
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
          <div className="qfd-3">
            <div style={CARD}>
              <h3 style={H3}>Revenue over time <span style={{ fontWeight: 500, color: INK3, fontSize: 12 }}>· {d.series.granularity === "day" ? "daily" : "weekly, weeks start Monday"}</span></h3>
              <ColumnChart label="Revenue over time" format={inrCompact}
                points={d.series.points.map(p => ({
                  label: dayText(p.from).replace(/ \d{4}$/, ""),
                  value: p.revenue,
                  tip: <><b>{d.series.granularity === "day" ? weekdayDayText(p.from) : rangeText(p.from, p.to)}</b><br />{inr(p.revenue)} · {p.orders} order{p.orders === 1 ? "" : "s"}</>,
                }))} />
            </div>
            <div style={CARD}>
              <h3 style={H3}>Orders by day of week</h3>
              <ColumnChart label="Orders by day of week" format={n => String(Math.round(n))} height={170}
                highlight={d.busiestWeekday ? d.weekdays.findIndex(w => w.day === d.busiestWeekday) : null}
                points={d.weekdays.map(w => ({ label: w.day.slice(0, 3), value: w.orders, tip: <><b>{w.day}</b>{w.day === d.busiestWeekday ? " · busiest" : ""}<br />{w.orders} orders · {inr(w.revenue)}</> }))} />
              {d.busiestWeekday && <p style={{ fontSize: 12, color: INK3, margin: "6px 0 0" }}>Darker = busiest ({d.busiestWeekday}).</p>}
            </div>
            <div style={CARD}>
              <h3 style={H3}>Order status</h3>
              <StatusDonut total={d.statuses.reduce((s, x) => s + x.count, 0)}
                items={d.statuses.map(s => ({ key: s.status, label: statusLabels[s.status] || s.status, count: s.count, color: statusColors[s.status] || "#9ca3af" }))} />
              <p style={{ fontSize: 11.5, color: INK3, margin: "8px 0 0" }}>Includes cancelled orders.</p>
            </div>
          </div>

          {/* ── Products ── */}
          <h2 style={H2}>Products {!productOn && <span style={{ fontWeight: 500, color: INK3, fontSize: 12 }}>· tap a product to filter everything to it</span>}</h2>
          <div className="qfd-2">
            <div style={CARD}>
              <h3 style={H3}>Top {d.products.byQuantity.length || ""} by quantity</h3>
              <HBarList rows={d.products.byQuantity.map(p => ({
                id: p.id, name: p.name, value: p.quantity, valueText: `${num(p.quantity)}${p.unit ? " " + p.unit : ""}`,
                tip: <><b>{p.name}</b><br />{p.qtyText}<br />{inr(p.revenue)} · {p.orders} orders</>,
                onClick: p.isProduct && !productOn ? () => pickProduct(p.id, p.name) : undefined,
              }))} />
            </div>
            <div style={CARD}>
              <h3 style={H3}>Top {d.products.byRevenue.length || ""} by revenue</h3>
              <HBarList rows={d.products.byRevenue.map(p => ({
                id: p.id, name: p.name, value: p.revenue, valueText: inr(p.revenue),
                tip: <><b>{p.name}</b><br />{inr(p.revenue)} · {Math.round(p.sharePct)}% of revenue<br />{p.qtyText} · {p.orders} orders</>,
                onClick: p.isProduct && !productOn ? () => pickProduct(p.id, p.name) : undefined,
              }))} />
            </div>
          </div>

          {/* ── Customers ── */}
          <h2 style={H2}>Customers</h2>
          <div className="qfd-2">
            <div style={CARD}>
              <h3 style={H3}>Top customers by revenue</h3>
              <HBarList emptyText="No customers in this period" rows={d.topCustomers.map(c => ({
                id: c.key, name: `${c.name}${c.city ? ` · ${c.city}` : ""}`, value: c.revenue, valueText: inr(c.revenue),
                tip: <><b>{c.name}</b>{c.isNew ? " · new" : ""}<br />{c.orders} order{c.orders === 1 ? "" : "s"} · {inr(c.revenue)}<br />Tap for the customer card</>,
                onClick: () => openCust(c.key, c.name),
              }))} />
            </div>
            <div style={CARD}>
              <h3 style={H3}>New vs returning</h3>
              {(() => {
                const n = d.newVsReturning.new, r = d.newVsReturning.returning, tot = n.customers + r.customers;
                if (!tot) return <p style={{ color: INK3, fontSize: 13 }}>No customers in this period</p>;
                return (
                  <>
                    <div style={{ display: "flex", height: 14, gap: 2, marginBottom: 12 }} aria-hidden>
                      {r.customers > 0 && <div style={{ flex: r.customers, background: QTY, borderRadius: n.customers ? "4px 0 0 4px" : 4 }} />}
                      {n.customers > 0 && <div style={{ flex: n.customers, background: QTY_SOFT, borderRadius: r.customers ? "0 4px 4px 0" : 4 }} />}
                    </div>
                    {([["Returning", r, QTY, "repeat"], ["New", n, QTY_SOFT, "new"]] as [string, Side, string, string][]).map(([label, v, color, kp]) => (
                      <button key={label} type="button" onClick={() => setKpiOpen(kp)} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", border: "none", background: "none", padding: "6px 0", cursor: "pointer", font: "inherit", textAlign: "left" }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: color, flexShrink: 0 }} />
                        <span style={{ flex: 1, fontSize: 13, color: INK }}>{label}: <b>{v.customers}</b> ({Math.round((v.customers / tot) * 100)}%)</span>
                        <span style={{ fontSize: 12.5, color: INK2 }}>{v.orders} orders · {inr(v.revenue)}</span>
                      </button>
                    ))}
                  </>
                );
              })()}
            </div>
          </div>

          <div className="qfd-2" style={{ marginTop: 14 }}>
            <div ref={winBackRef} style={{ ...CARD, scrollMarginTop: 80 }}>
              <h3 style={H3}>Customers to win back <span style={{ fontWeight: 500, color: INK3, fontSize: 12 }}>· 3+ orders, none in 21 days{f.city !== "all" ? ` · ${cityLabel}` : ""}</span></h3>
              {d.winBack.length === 0 ? <p style={{ color: INK3, fontSize: 13 }}>No regulars have gone quiet. 👍</p> : (
                <>
                  {(allWinBack ? d.winBack : d.winBack.slice(0, 6)).map(c => (
                    <div key={c.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid #f1f5f9" }}>
                      <button type="button" onClick={() => openCust(c.key, c.name)} style={{ flex: 1, minWidth: 0, border: "none", background: "none", padding: 0, textAlign: "left", cursor: "pointer", font: "inherit" }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: INK, overflowWrap: "anywhere" }}>{c.name}{c.city ? <span style={{ fontWeight: 400, color: INK3 }}> · {c.city}</span> : ""}</div>
                        <div className="notranslate" translate="no" style={{ fontSize: 12, color: INK3 }}>{c.orders} orders · {inr(c.spent)} · last {dayText(c.lastOrder)} ({c.daysSince} days ago){c.usual.length ? ` · usual: ${c.usual.join(", ")}` : ""}</div>
                      </button>
                      {c.nudgeUrl ? <a href={c.nudgeUrl} target="_blank" rel="noopener noreferrer" title={c.nudgeText ?? undefined}
                        style={{ flexShrink: 0, background: "#16a34a", color: "#fff", borderRadius: 8, padding: "7px 12px", fontSize: 12.5, fontWeight: 700, textDecoration: "none" }}>Nudge</a>
                        : <span style={{ fontSize: 11.5, color: INK3 }}>no phone</span>}
                    </div>
                  ))}
                  {d.winBack.length > 6 && <button type="button" style={{ ...LINK_BTN, marginTop: 6 }} onClick={() => setAllWinBack(x => !x)}>{allWinBack ? "Show fewer" : `Show all ${d.winBack.length}${d.winBackTotal > d.winBack.length ? ` of ${d.winBackTotal}` : ""}`}</button>}
                  <p style={{ fontSize: 11.5, color: INK3, margin: "8px 0 0" }}>Nudge opens WhatsApp with the message ready; you press Send.</p>
                </>
              )}
            </div>
            <div style={CARD}>
              <h3 style={H3}>Repeat customers <span style={{ fontWeight: 500, color: INK3, fontSize: 12 }}>· ordered before this period</span></h3>
              {d.repeatCustomers.length === 0 ? <p style={{ color: INK3, fontSize: 13 }}>No repeat customers in this period.</p> : (
                <>
                  <CustRows rows={allRepeat ? d.repeatCustomers : d.repeatCustomers.slice(0, 8)} onCustomer={openCust} />
                  {d.repeatCustomers.length > 8 && <button type="button" style={{ ...LINK_BTN, marginTop: 6 }} onClick={() => setAllRepeat(x => !x)}>{allRepeat ? "Show fewer" : `Show all ${d.repeatCustomers.length}`}</button>}
                </>
              )}
            </div>
          </div>

          {/* ── Operations ── */}
          <h2 style={H2}>Operations</h2>
          <div className="qfd-2">
            <div style={CARD}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 style={{ ...H3, margin: 0 }}>Packing list</h3>
                  <div className="notranslate" translate="no" style={{ fontSize: 12.5, color: INK2, marginTop: 2 }}>
                    {weekdayDayText(d.packing.date)}{d.packing.isToday ? " (today)" : ""} · {d.packing.orders} order{d.packing.orders === 1 ? "" : "s"}{f.city !== "all" ? ` · ${cityLabel}` : ""}
                  </div>
                </div>
                <button type="button" onClick={() => printPacking(d.packing, cityLabel)} disabled={!d.packing.orders}
                  style={{ border: "1.5px solid #e5e7eb", background: "#fff", borderRadius: 9, padding: "7px 12px", fontSize: 13, fontWeight: 700, color: INK, cursor: d.packing.orders ? "pointer" : "default" }}>🖨 Print</button>
              </div>
              {d.packing.rows.length === 0 ? <p style={{ color: INK3, fontSize: 13 }}>Nothing to pack yet.</p> : (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead><tr>{["Product", "Total", "Orders"].map((h, i) => <th key={h} style={{ textAlign: i ? "right" : "left", color: INK3, fontWeight: 600, fontSize: 11.5, padding: i ? "4px 0 6px 10px" : "4px 0 6px", whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
                  <tbody>{(allPacking ? d.packing.rows : d.packing.rows.slice(0, 12)).map(r => (
                    <tr key={r.id} style={{ borderTop: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "7px 6px 7px 0", color: INK, overflowWrap: "anywhere" }}>{r.name}</td>
                      <td style={{ padding: "7px 0", textAlign: "right", fontWeight: 700, color: INK, whiteSpace: "nowrap" }}>{r.qtyText}</td>
                      <td style={{ padding: "7px 0 7px 10px", textAlign: "right", color: INK2 }}>{r.orders}</td>
                    </tr>))}
                  </tbody>
                </table>
              )}
              {d.packing.rows.length > 12 && <button type="button" style={{ ...LINK_BTN, marginTop: 6 }} onClick={() => setAllPacking(x => !x)}>{allPacking ? "Show fewer" : `Show all ${d.packing.rows.length} products`}</button>}
              <p style={{ fontSize: 11.5, color: INK3, margin: "8px 0 0" }}>Print always includes every product. Pending, confirmed and out-for-delivery orders for this date. Follows the City filter only.</p>
            </div>
            <div style={CARD}>
              <h3 style={H3}>Recent orders <span style={{ fontWeight: 500, color: INK3, fontSize: 12 }}>· latest in this period</span></h3>
              {d.recentOrders.length === 0 ? <p style={{ color: INK3, fontSize: 13 }}>No orders in this period.</p> : <OrderRows rows={d.recentOrders} onCustomer={openCust} />}
            </div>
          </div>

          {/* ── Data notes ── */}
          <div style={{ fontSize: 12, color: INK3, lineHeight: 1.6, margin: "1.4rem 0 .5rem" }}>
            <b>Notes:</b> revenue excludes cancelled orders and delivery fees. Order date = the date the customer ordered (India time).
            Compared with the same number of days just before ({prevText}). One mobile number = one customer.
            {d.fewOrders && " Few orders in this period, so % changes may swing."}
          </div>
        </div>
      )}

      {kpiOpen && !cust && <KpiOrders kpi={kpiOpen} query={query} apiBase={apiBase} headers={headers} onClose={() => setKpiOpen(null)} onCustomer={openCust} onUnauthorized={onUnauthorized} />}
      {cust && <CustomerCard customerKey={cust.key} name={cust.name} query={query} apiBase={apiBase} headers={headers} onClose={() => setCust(null)} onUnauthorized={onUnauthorized} />}
    </div>
  );
}

