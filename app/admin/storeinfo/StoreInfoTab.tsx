"use client";
// Admin → Store Info: a page of section cards. Today one card, "Delivery & offers"; more cards
// (Contact, Social media, Delivery days) can be added to SECTIONS later without touching the others.
// Values are saved on the server (PUT /api/admin/store-info, admin only, validated there too) and
// every website page picks them up within about a minute (app/lib/storeInfo.ts).
import { useEffect, useState } from "react";
import { announceStoreInfo, type StoreInfo } from "../../lib/storeInfo";

interface Props {
  apiBase: string;
  token: string;
  onUnauthorized: () => void;
  toast: (msg: string, ok?: boolean) => void;
}

const MAX_AMOUNT = 100000; // same limit as the server
const CARD: React.CSSProperties = { background: "#fff", borderRadius: "16px", padding: "1.8rem", boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: "1.5rem", border: "1px solid #f1f5f9" };
const INPUT: React.CSSProperties = { width: "100%", padding: "9px 12px 9px 26px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13.5px", boxSizing: "border-box", background: "#fff", color: "#111827" };

type Field = keyof StoreInfo;
const FIELDS: { key: Field; label: string; help: (v: Record<Field, string>) => string }[] = [
  { key: "freeDeliveryFrom", label: "Free delivery from ₹", help: v => `Orders of ₹${v.freeDeliveryFrom || "…"} and above get free delivery.` },
  { key: "deliveryCharge", label: "Delivery charge ₹", help: v => `Charged on orders below ₹${v.freeDeliveryFrom || "…"}.` },
  { key: "freeMicrogreensFrom", label: "Free microgreens from ₹", help: () => "Shown on the website as an offer. Not added to orders automatically." },
];

/** "" when OK, else the message. Whole rupees, 0 or more. */
export function amountError(raw: string): string {
  const t = raw.trim();
  if (!t) return "Enter an amount (0 or more).";
  if (!/^\d+$/.test(t)) return "Whole rupees only, 0 or more.";
  if (Number(t) > MAX_AMOUNT) return `At most ₹${MAX_AMOUNT}.`;
  return "";
}

function DeliveryOffersCard({ apiBase, token, onUnauthorized, toast }: Props) {
  const [saved, setSaved] = useState<StoreInfo | null>(null); // last value from the server
  const [vals, setVals] = useState<Record<Field, string>>({ freeDeliveryFrom: "", deliveryCharge: "", freeMicrogreensFrom: "" });
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState<{ field?: string; message: string } | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let off = false;
    setLoadError("");
    fetch(`${apiBase}/api/admin/store-info`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then(async r => {
        if (r.status === 401) { onUnauthorized(); return; }
        const d = await r.json().catch(() => null);
        if (!r.ok || !d) throw new Error(d?.message || `error ${r.status}`);
        if (off) return;
        setSaved(d);
        setVals({ freeDeliveryFrom: String(d.freeDeliveryFrom), deliveryCharge: String(d.deliveryCharge), freeMicrogreensFrom: String(d.freeMicrogreensFrom) });
      })
      .catch(() => { if (!off) setLoadError("Couldn't load Store Info. Check your connection and try again."); });
    return () => { off = true; };
  }, [apiBase, token, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const errs = Object.fromEntries(FIELDS.map(f => [f.key, amountError(vals[f.key])])) as Record<Field, string>;
  const hasErrors = FIELDS.some(f => errs[f.key]);
  const changed = !!saved && FIELDS.some(f => vals[f.key].trim() !== String(saved[f.key]));
  const disabled = !saved || saving;

  function change(k: Field, v: string) {
    setVals(s => ({ ...s, [k]: v }));
    setSavedMsg(false); setServerError(null);
  }

  async function save() {
    if (disabled) return;
    setShowErrors(true);
    if (hasErrors) return;
    setSaving(true); setServerError(null); setSavedMsg(false);
    try {
      const body = { freeDeliveryFrom: Number(vals.freeDeliveryFrom), deliveryCharge: Number(vals.deliveryCharge), freeMicrogreensFrom: Number(vals.freeMicrogreensFrom) };
      const r = await fetch(`${apiBase}/api/admin/store-info`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (r.status === 401) { onUnauthorized(); return; }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setServerError({ field: d.field, message: d.message || `Couldn't save (error ${r.status}).` }); return; }
      setSaved(d);
      setVals({ freeDeliveryFrom: String(d.freeDeliveryFrom), deliveryCharge: String(d.deliveryCharge), freeMicrogreensFrom: String(d.freeMicrogreensFrom) });
      announceStoreInfo(d); // this tab's previews (Add / Edit order) at once + this browser's other open tabs
      setShowErrors(false); setSavedMsg(true);
      toast("✓ Store Info saved");
    } catch {
      setServerError({ message: "Couldn't save. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section style={CARD} aria-labelledby="si-delivery-title" data-store-card="delivery">
      <style>{`
        .si-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px 16px}
        .si-input:focus{outline:none;border-color:#2d8a4e!important;box-shadow:0 0 0 3px rgba(45,138,78,.12)}
        @media (pointer:coarse),(max-width:760px){.si-input{font-size:16px!important}}
      `}</style>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
        <span style={{ fontSize: "22px" }} aria-hidden="true">🚚</span>
        <h2 id="si-delivery-title" style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#111827" }}>Delivery &amp; offers</h2>
      </div>
      <p style={{ margin: "0 0 14px", fontSize: "13px", color: "#6b7280", lineHeight: 1.7 }}>
        Shown on every page of the website (top bar, footer, cart, checkout). The server uses the free-delivery amount and the charge for every new order.
      </p>

      {loadError ? (
        <div role="alert" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "9px 12px", fontSize: "12.5px", color: "#dc2626", display: "flex", gap: "10px", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <span>{loadError}</span>
          <button type="button" onClick={() => setReload(n => n + 1)} style={{ padding: "6px 12px", background: "#fff", color: "#dc2626", border: "1px solid #fecaca", borderRadius: "8px", fontWeight: 600, fontSize: "12.5px", cursor: "pointer" }}>Try again</button>
        </div>
      ) : (
        <form onSubmit={e => { e.preventDefault(); save(); }} noValidate>
          <div className="si-grid">
            {FIELDS.map(f => {
              const err = (serverError?.field === f.key && serverError.message) || (showErrors ? errs[f.key] : "");
              return (
                <div key={f.key} style={{ minWidth: 0 }}>
                  <label htmlFor={`si-${f.key}`} style={{ display: "block", fontSize: "12.5px", fontWeight: 700, color: "#374151", marginBottom: "5px" }}>{f.label}</label>
                  <div style={{ position: "relative" }}>
                    <span aria-hidden="true" style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)", color: "#6b7280", fontSize: "13.5px", pointerEvents: "none" }}>₹</span>
                    <input id={`si-${f.key}`} name={f.key} className="si-input" type="text" inputMode="numeric" autoComplete="off"
                      value={vals[f.key]} onChange={e => change(f.key, e.target.value)} disabled={disabled}
                      aria-invalid={!!err} aria-describedby={`si-${f.key}-help${err ? ` si-${f.key}-err` : ""}`}
                      style={{ ...INPUT, borderColor: err ? "#fca5a5" : "#e5e7eb", background: disabled ? "#f9fafb" : "#fff" }} />
                  </div>
                  {err && <div id={`si-${f.key}-err`} role="alert" style={{ fontSize: "12px", color: "#dc2626", marginTop: "4px" }}>{err}</div>}
                  <div id={`si-${f.key}-help`} style={{ fontSize: "11.5px", color: "#6b7280", marginTop: "4px", lineHeight: 1.5 }}>{f.help(vals)}</div>
                </div>
              );
            })}
          </div>

          {serverError && !serverError.field && (
            <div role="alert" style={{ marginTop: "12px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "9px 12px", fontSize: "12.5px", color: "#dc2626" }}>{serverError.message}</div>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "16px", flexWrap: "wrap" }}>
            {/* enabled (solid green, "Save changes") the moment any box differs from the saved value */}
            <button type="submit" disabled={disabled || !changed} data-store-save data-changed={changed ? "1" : "0"}
              style={{ padding: "9px 18px", background: disabled || !changed ? "#f3f4f6" : "#2d8a4e", color: disabled || !changed ? "#9ca3af" : "#fff", border: disabled || !changed ? "1px solid #e5e7eb" : "1px solid #2d8a4e", borderRadius: "9px", fontWeight: 700, fontSize: "13.5px", cursor: saving ? "wait" : disabled || !changed ? "not-allowed" : "pointer", boxShadow: !disabled && changed ? "0 2px 8px rgba(45,138,78,.3)" : "none" }}>
              {saving ? "Saving…" : changed ? "Save changes" : "Save"}
            </button>
            {!saved && !loadError && <span style={{ fontSize: "12px", color: "#6b7280" }}>Loading…</span>}
            {changed && !saving && <span role="status" data-store-unsaved style={{ fontSize: "12.5px", fontWeight: 700, color: "#b45309" }}>● Unsaved changes</span>}
            {savedMsg && !changed && saved && <span role="status" data-store-saved style={{ fontSize: "12.5px", fontWeight: 700, color: "#16a34a" }}>✓ Saved: free delivery from ₹{saved.freeDeliveryFrom}, charge ₹{saved.deliveryCharge}, free microgreens from ₹{saved.freeMicrogreensFrom}</span>}
          </div>
        </form>
      )}

      <p data-store-note style={{ margin: "14px 0 0", padding: "9px 12px", background: "#f9fafb", borderRadius: "8px", fontSize: "12.5px", color: "#4b5563" }}>
        Applies to new orders only. Old orders keep their charge.
      </p>
    </section>
  );
}

// Section cards, top to bottom. Add a new card here (e.g. Contact, Social media, Delivery days).
const SECTIONS: { id: string; Card: (p: Props) => React.ReactElement }[] = [
  { id: "delivery", Card: DeliveryOffersCard },
];

export default function StoreInfoTab(props: Props) {
  return (
    <div data-store-info>
      <div style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#111827", margin: "0 0 4px" }}>Store Info</h1>
        <p style={{ color: "#6b7280", fontSize: "13px", margin: 0 }}>Details customers see on the website. Saved values show on every page within about a minute.</p>
      </div>
      {SECTIONS.map(({ id, Card }) => <Card key={id} {...props} />)}
    </div>
  );
}
