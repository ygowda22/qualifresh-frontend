"use client";
// Delivery date for the admin New order form and Edit panel: quick picks (the next 2 delivery dates on
// or after the ORDER date; the order date itself, "(same day)", if it is a delivery day) and a native
// calendar for any other date. The chosen date is
// shown with its English day name; a day that is not a configured delivery day gets a small grey
// note (allowed, never blocked).
import { todayIn, type DeliveryConfig } from "../lib/deliverySlots";
import { PICK_DELIVERY_DATE, fullDayDate, isDeliveryDay, isIsoDate, quickPicks } from "./orderDates";

interface Props {
  id: string;
  value: string;                 // "YYYY-MM-DD" or ""
  onChange: (iso: string) => void;
  cfg: DeliveryConfig;
  now: Date;
  min?: string;                  // earliest allowed (the order date); quick picks start here
  max?: string;                  // latest allowed
  error?: string;                // shown under a chosen date (an empty date shows "Pick a delivery date" in red instead)
}

export default function DeliveryDatePicker({ id, value, onChange, cfg, now, min = "", max = "", error = "" }: Props) {
  const picks = quickPicks(cfg, min || todayIn(cfg.timeZone, now)).filter(p => !max || p.date <= max);
  const valid = isIsoDate(value);
  return (
    <div role="group" aria-labelledby={`${id}-label`}>
      <div id={`${id}-label`} style={{ fontSize: "12px", fontWeight: 700, color: "#374151", marginBottom: "6px" }}>Delivery date</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }} translate="no" className="notranslate">
        {picks.map(p => (
          <button key={p.date} type="button" className="oe-chip" aria-pressed={value === p.date} onClick={() => onChange(p.date)} data-pick={p.date}>{p.label}</button>
        ))}
      </div>
      <label className="oe-field" style={{ marginTop: "8px", marginBottom: 0 }}>
        <span style={{ fontWeight: 600, color: "#6b7280" }}>Pick another delivery date</span>
        <input id={`${id}-other`} type="date" className={`oe-input${error ? " err" : ""}`} value={valid ? value : ""} min={min || undefined} max={max || undefined}
          onChange={e => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={`${id}-chosen`} style={{ maxWidth: "220px" }} />
      </label>
      <div id={`${id}-chosen`} aria-live="polite" style={{ marginTop: "6px", minHeight: "18px" }}>
        {!valid && <div style={{ fontSize: "13px", fontWeight: 700, color: "#dc2626" }} data-pick-prompt>{PICK_DELIVERY_DATE}</div>}
        {valid && (
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#111827" }} translate="no" className="notranslate" data-chosen-line>
            <span style={{ color: "#166534" }} aria-hidden="true">✓ </span>Delivery date: <span data-chosen>{fullDayDate(value)}</span>
          </div>
        )}
        {valid && !isDeliveryDay(value, cfg) && <div className="oe-note" data-not-delivery-day>Not a regular delivery day</div>}
      </div>
      {error && valid && <div className="oe-err" role="alert">{error}</div>}
    </div>
  );
}
