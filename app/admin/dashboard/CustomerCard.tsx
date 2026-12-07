"use client";
// Customer card (GET /api/admin/dashboard/customer/:key): city, customer since, average days between
// orders, orders / spent / average in the period, and what they ordered (quantity, amount, times).
import { useEffect, useState } from "react";
import { Sheet, OrderRows } from "./KpiOrders";
import { inr, dayText, rangeText, errorText, type CustomerCardData } from "./periods";
import { INK, INK3 } from "./charts";
import CustomerName, { nameText } from "../CustomerName";
import EnglishNameField from "../EnglishNameField";

export default function CustomerCard({ customerKey, name, query, apiBase, headers, token, onClose, onUnauthorized, onNameSaved }: {
  customerKey: string; name: string; query: string; apiBase: string; headers: () => Record<string, string>; onClose: () => void; onUnauthorized: () => void;
  token: string; onNameSaved?: () => void; // "Name in English" correction (applies to all orders of the mobile)
}) {
  const [c, setC] = useState<CustomerCardData | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let off = false;
    fetch(`${apiBase}/api/admin/dashboard/customer/${encodeURIComponent(customerKey)}?${query}`, { headers: headers() })
      .then(async r => { if (r.status === 401) { onUnauthorized(); return; } const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.message || `Error ${r.status}`); if (!off) setC(d); })
      .catch(e => { if (!off) setErr(errorText(e, "Could not load")); });
    return () => { off = true; };
  }, [customerKey, query, apiBase]); // eslint-disable-line react-hooks/exhaustive-deps

  const fact = (label: string, value: string) => (
    <div style={{ background: "#f9fafb", borderRadius: 10, padding: "8px 10px", minWidth: 0 }}>
      <div style={{ fontSize: 11.5, color: INK3 }}>{label}</div>
      <div className="notranslate" translate="no" style={{ fontSize: 14, fontWeight: 700, color: INK, overflowWrap: "anywhere" }}>{value}</div>
    </div>
  );
  return (
    <Sheet title={c ? nameText(c.name, c.nameEnglish) : name}
      titleNode={c ? <CustomerName name={c.name} english={c.nameEnglish} style={{ fontWeight: 800 }} originalStyle={{ fontWeight: 500 }} /> : undefined}
      sub={c ? [c.city, c.customerSince && `customer since ${dayText(c.customerSince)}`].filter(Boolean).join(" · ") : undefined} onClose={onClose}>
      {err && <p style={{ color: "#b91c1c", fontSize: 13 }}>{err}</p>}
      {!c && !err && <p style={{ color: INK3, fontSize: 13 }}>Loading…</p>}
      {c && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8, marginBottom: 12 }}>
            {fact("Orders in period", String(c.period.orders))}
            {fact("Spent in period", inr(c.period.spent))}
            {fact("Average order", c.period.orders ? inr(c.period.avg) : "—")}
            {fact("Days between orders", c.avgDaysBetweenOrders === null ? "—" : `${Math.round(c.avgDaysBetweenOrders)} days avg`)}
            {fact("Orders ever", `${c.ordersEver} · ${inr(c.spentEver)}`)}
            {fact("Last order", c.lastOrder ? dayText(c.lastOrder) : "—")}
          </div>
          <div style={{ marginBottom: 12 }}>
            {/* no mobile number → shown, but can't be saved (nameOrderId is null) */}
            <EnglishNameField id="cc-name-en" apiBase={apiBase} token={token} orderId={c.nameOrderId ?? null}
              value={c.nameEnglish || c.name} correction={c.nameCorrection} hasMobile={!!c.nameOrderId}
              onSaved={r => { setC(x => (x ? { ...x, nameEnglish: r.nameEnglish, nameCorrection: r.nameCorrection } : x)); onNameSaved?.(); }}
              onUnauthorized={onUnauthorized} />
          </div>
          {c.nudgeUrl && (
            <a href={c.nudgeUrl} target="_blank" rel="noopener noreferrer"
              style={{ display: "inline-block", marginBottom: 12, background: "#16a34a", color: "#fff", borderRadius: 9, padding: "8px 14px", fontSize: 13, fontWeight: 700, textDecoration: "none" }}>
              WhatsApp Nudge
            </a>
          )}
          <h3 style={{ fontSize: 13.5, fontWeight: 800, color: INK, margin: "4px 0 6px" }}>What they ordered · {rangeText(c.period.from, c.period.to)}</h3>
          {c.items.length === 0 ? <p style={{ color: INK3, fontSize: 13 }}>No orders in this period.</p> : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead><tr>{["Item", "Quantity", "Amount", "Times"].map((h, i) => <th key={h} style={{ textAlign: i ? "right" : "left", color: INK3, fontWeight: 600, fontSize: 11.5, padding: i ? "4px 0 6px 10px" : "4px 0 6px", whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
              <tbody>
                {c.items.map(it => (
                  <tr key={it.id} style={{ borderTop: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "7px 6px 7px 0", color: INK, overflowWrap: "anywhere" }}>{it.name}</td>
                    <td style={{ padding: "7px 0", textAlign: "right", color: INK, whiteSpace: "nowrap" }}>{it.qtyText}</td>
                    <td style={{ padding: "7px 0 7px 8px", textAlign: "right", color: INK, fontWeight: 700 }}>{inr(it.amount)}</td>
                    <td style={{ padding: "7px 0 7px 8px", textAlign: "right", color: INK }}>{it.times}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {c.orders.length > 0 && <>
            <h3 style={{ fontSize: 13.5, fontWeight: 800, color: INK, margin: "14px 0 2px" }}>Orders in period</h3>
            <OrderRows rows={c.orders} />
          </>}
        </>
      )}
    </Sheet>
  );
}
