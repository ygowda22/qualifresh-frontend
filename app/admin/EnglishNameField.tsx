"use client";
// "Name in English" (admin only): shows the automatic (or corrected) English name; the admin can correct it.
// Saved for the customer's mobile number (PUT /api/admin/customer-names), so it applies to all their
// orders, past and future. Empty + Save = back to the automatic name. Its own Save button: separate
// from the order's items / delivery date save.
import { useState } from "react";
import { dayDateTime12 } from "./orderDates";

export interface EnglishNameSaved { nameEnglish: string; nameCorrection: { by: string; at: string } | null; nameEnglishAuto: string }

const TZ = "Asia/Kolkata";
// 16px text on touch screens / narrow windows: iPhone doesn't zoom when the field is tapped
const EN_CSS = `
.qf-en-input{flex:1 1 180px;min-width:0;box-sizing:border-box;padding:7px 10px;border-radius:8px;border:1.5px solid #e5e7eb;font-size:13px;background:#fff;color:#111827;font-family:inherit}
.qf-en-input.err{border-color:#ef4444}
.qf-en-input:disabled{background:#f9fafb;color:#6b7280}
.qf-en-save{padding:9px 16px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;border:none;font-family:inherit;white-space:nowrap;background:#2d8a4e;color:#fff}
.qf-en-save:disabled{cursor:not-allowed;opacity:.55}
.qf-en-input:focus-visible,.qf-en-save:focus-visible{outline:2px solid #2d8a4e;outline-offset:2px}
@media(pointer:coarse),(max-width:1023px){.qf-en-input{font-size:16px}.qf-en-save{min-height:44px}}
`;
// same rule as the server: English letters, digits 0–9, spaces and . ' ’ - / # ( ); no other scripts, no emoji
const ENGLISH_NAME = /^[\p{Script=Latin}\p{M}0-9][\p{Script=Latin}\p{M}0-9 .'’\-/#()]*$/u;
const ENGLISH_NAME_MESSAGE = "Use English letters and numbers only (spaces and . ' - / # are fine).";

export default function EnglishNameField({ id, apiBase, token, orderId, value, correction, hasMobile, onSaved, onUnauthorized, compact }: {
  id: string; apiBase: string; token: string;
  orderId: string | null;                             // any order of this customer
  value: string;                                      // English name shown now
  correction: { by?: string; at?: string } | null | undefined;
  hasMobile: boolean;
  onSaved: (r: EnglishNameSaved) => void;
  onUnauthorized: () => void;
  compact?: boolean;
}) {
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(value);
  const [corr, setCorr] = useState(correction || null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const clean = text.replace(/\s+/g, " ").trim();
  const localErr = clean && !ENGLISH_NAME.test(clean) ? ENGLISH_NAME_MESSAGE : clean.length > 100 ? "At most 100 characters." : "";
  const dirty = clean !== saved.trim();
  const disabled = !hasMobile || !orderId;

  async function save() {
    if (busy || disabled || localErr || !dirty) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(`${apiBase}/api/admin/customer-names`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ orderId, nameEnglish: clean }) });
      if (r.status === 401) { onUnauthorized(); return; }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg({ ok: false, text: d.message || `Could not save (${r.status})` }); return; }
      setText(d.nameEnglish); setSaved(d.nameEnglish); setCorr(d.nameCorrection);
      setMsg({ ok: true, text: d.nameCorrection ? "Saved for all orders of this customer." : "Back to the automatic name." });
      onSaved(d);
    } catch { setMsg({ ok: false, text: "Network error — try again." }); }
    finally { setBusy(false); }
  }

  return (
    <div data-english-name style={{ marginBottom: compact ? 10 : 0 }}>
      <style>{EN_CSS}</style>
      <label htmlFor={id} style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 4 }}>Name in English</label>
      <div style={{ display: "flex", gap: 8, alignItems: "stretch", flexWrap: "wrap" }}>
        <input id={id} className={`qf-en-input${localErr ? " err" : ""}`} value={text} disabled={disabled || busy} maxLength={120} autoComplete="off" spellCheck={false}
          onChange={e => { setText(e.target.value); setMsg(null); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
          aria-invalid={!!localErr} aria-describedby={`${id}-note`} />
        <button type="button" className="qf-en-save" onClick={save} disabled={disabled || busy || !!localErr || !dirty}>{busy ? "Saving…" : "Save name"}</button>
      </div>
      <div id={`${id}-note`} style={{ fontSize: 11.5, marginTop: 4, color: localErr || (msg && !msg.ok) ? "#dc2626" : msg?.ok ? "#166534" : "#9ca3af" }} role={msg || localErr ? "status" : undefined}>
        {disabled ? "No mobile number — the English name can't be saved for this customer."
          : localErr || msg?.text
          || (corr?.at ? `Corrected by ${corr.by || "admin"} · ${dayDateTime12(new Date(corr.at), TZ)}. Applies to all their orders; empty + Save = automatic.`
            : "Automatic. Correct it once and it applies to all orders of this mobile number.")}
      </div>
    </div>
  );
}
