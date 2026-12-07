"use client";
// The list behind a KPI tile: orders (Revenue / Orders / Avg order value) or customers (Customers /
// New / Repeat), from GET /api/admin/dashboard/orders. Also exports Sheet, the dashboard's modal shell.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { inr, dayText, rangeText, weekdayDayText, errorText, type KpiList, type OrderRowData, type PeriodCustomer } from "./periods";
import { INK, INK2, INK3 } from "./charts";
import { englishSlotLabel } from "../../lib/deliverySlots";
import CustomerName from "../CustomerName";

export function Sheet({ title, titleNode, sub, onClose, children }: { title: string; titleNode?: ReactNode; sub?: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => { // focus the close button on open; Esc closes; focus returns to the opener
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); back?.focus?.(); };
  }, []);
  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 900 }} />
      <div role="dialog" aria-modal="true" aria-label={title}
        style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "min(640px, 94vw)", maxHeight: "88vh", overflowY: "auto",
          background: "#fff", borderRadius: 16, padding: "1.2rem 1.2rem 1.4rem", zIndex: 1000, boxShadow: "0 24px 60px rgba(0,0,0,.25)", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK, overflowWrap: "anywhere" }}>{titleNode ?? title}</h2>
            {sub && <div style={{ fontSize: 12.5, color: INK3, marginTop: 2 }}>{sub}</div>}
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close"
            style={{ border: "none", background: "#f3f4f6", borderRadius: 8, width: 34, height: 34, fontSize: 18, cursor: "pointer", color: INK2, flexShrink: 0 }}>×</button>
        </div>
        {children}
      </div>
    </>
  );
}

export const STATUS_TEXT: Record<string, string> = { pending: "Pending", confirmed: "Confirmed", out_for_delivery: "Out for Delivery", delivered: "Delivered", cancelled: "Cancelled" };
/** Status as neutral text (status colours are kept for the donut only). */
export const StatusText = ({ s }: { s: string }) => (
  <span style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 6, background: "#f3f4f6", color: INK2, fontWeight: 600, whiteSpace: "nowrap" }}>{STATUS_TEXT[s] || s}</span>
);
/** Delivery day + date: "Wednesday, 9 Dec"; older orders without a date → their day name. */
export const deliveryText = (o: { deliveryDate?: string; deliverySlot?: string }) =>
  o.deliveryDate ? weekdayDayText(o.deliveryDate) : o.deliverySlot ? englishSlotLabel(o.deliverySlot) : "—";

type OrderRow = OrderRowData;
type CustRow = PeriodCustomer;

/** Order rows. With onOrder the whole row is a button (opens the order in the Orders tab). */
export function OrderRows({ rows, onCustomer, onOrder }: { rows: OrderRow[]; onCustomer?: (key: string, name: string) => void; onOrder?: (o: OrderRow) => void }) {
  const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: "2px 10px", padding: "9px 0", borderTop: "1px solid #f1f5f9" };
  return (
    <div>
      {rows.map(o => {
        const cells = (<>
          <div style={{ minWidth: 0, fontSize: 13 }}>
            <span style={{ fontWeight: 700, color: "#2d8a4e" }}>{o.orderNumber}</span>
            {onCustomer && !onOrder ? <button type="button" onClick={() => onCustomer(o.customerKey, o.customer)} style={{ border: "none", background: "none", padding: 0, marginLeft: 8, color: INK, font: "inherit", cursor: "pointer", textDecoration: "underline", textDecorationColor: "#d1d5db", overflowWrap: "anywhere", textAlign: "left" }}><CustomerName name={o.customer} english={o.customerEnglish} /></button>
              : <span style={{ marginLeft: 8, color: INK }}><CustomerName name={o.customer} english={o.customerEnglish} /></span>}
          </div>
          <div style={{ fontWeight: 700, fontSize: 13, color: INK, textAlign: "right" }}>{inr(o.amount)}</div>
          <div className="notranslate" translate="no" style={{ fontSize: 12, color: INK3, minWidth: 0 }}>
            Ordered {dayText(o.date)} · Delivery {deliveryText(o)}{o.city ? ` · ${o.city}` : ""}
          </div>
          <div style={{ textAlign: "right" }}><StatusText s={o.status} /></div>
        </>);
        return onOrder
          ? <button key={o.id} type="button" onClick={() => onOrder(o)} aria-label={`Open order ${o.orderNumber} in the Orders tab`}
              style={{ ...grid, width: "100%", textAlign: "left", background: "none", border: "none", borderTop: "1px solid #f1f5f9", cursor: "pointer", font: "inherit", paddingLeft: 0, paddingRight: 0 }}>{cells}</button>
          : <div key={o.id} style={grid}>{cells}</div>;
      })}
    </div>
  );
}

export function CustRows({ rows, onCustomer }: { rows: CustRow[]; onCustomer: (key: string, name: string) => void }) {
  return (
    <div>
      {rows.map(c => (
        <button key={c.key} type="button" onClick={() => onCustomer(c.key, c.name)}
          style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: "2px 10px", width: "100%", textAlign: "left", background: "none", border: "none", borderTop: "1px solid #f1f5f9", padding: "9px 0", cursor: "pointer", font: "inherit" }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: INK, overflowWrap: "anywhere" }}><CustomerName name={c.name} english={c.nameEnglish} />{c.isNew && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: "#166534", background: "#dcfce7", borderRadius: 6, padding: "1px 6px" }}>First-time</span>}</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: INK, textAlign: "right" }}>{inr(c.revenue)}</span>
          <span className="notranslate" translate="no" style={{ fontSize: 12, color: INK3 }}>{c.orders} order{c.orders === 1 ? "" : "s"} in period · {c.ordersEver} ever{c.city ? ` · ${c.city}` : ""}{c.firstOrder ? ` · since ${dayText(c.firstOrder)}` : ""}</span>
          <span />
        </button>
      ))}
    </div>
  );
}

const TITLES: Record<string, string> = { revenue: "Orders behind revenue", orders: "Orders", aov: "Orders behind the average", customers: "Customers", new: "First-time customers", repeat: "Repeat customers" };

export default function KpiOrders({ kpi, query, apiBase, headers, onClose, onCustomer, onUnauthorized }: {
  kpi: string; query: string; apiBase: string; headers: () => Record<string, string>; onClose: () => void;
  onCustomer: (key: string, name: string) => void; onUnauthorized: () => void;
}) {
  const [data, setData] = useState<KpiList | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let off = false;
    fetch(`${apiBase}/api/admin/dashboard/orders?${query}&kpi=${kpi}`, { headers: headers() })
      .then(async r => { if (r.status === 401) { onUnauthorized(); return; } const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.message || `Error ${r.status}`); if (!off) setData(d); })
      .catch(e => { if (!off) setErr(errorText(e, "Could not load")); });
    return () => { off = true; };
  }, [kpi, query, apiBase]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = data?.rows.reduce((s, r) => s + ("amount" in r ? r.amount : r.revenue), 0) ?? 0;
  return (
    <Sheet title={TITLES[kpi] || "List"} onClose={onClose}
      sub={data ? `${rangeText(data.period.from, data.period.to)} · ${data.rows.length} ${data.kind === "orders" ? "orders" : "customers"} · ${inr(Math.round(total * 100) / 100)}` : undefined}>
      {err && <p style={{ color: "#b91c1c", fontSize: 13 }}>{err}</p>}
      {!data && !err && <p style={{ color: INK3, fontSize: 13 }}>Loading…</p>}
      {data && data.rows.length === 0 && <p style={{ color: INK3, fontSize: 13 }}>Nothing in this period.</p>}
      {data?.kind === "orders" && <OrderRows rows={data.rows as OrderRow[]} onCustomer={onCustomer} />}
      {data?.kind === "customers" && <CustRows rows={data.rows as CustRow[]} onCustomer={onCustomer} />}
    </Sheet>
  );
}
