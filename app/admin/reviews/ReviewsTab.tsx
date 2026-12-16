"use client";
// Admin → Reviews (customer reviews, Phase 1). Three tabs:
//   To approve       — 4–5★ reviews with text + the customer's OK to show them → Approve (opens the usual
//                      testimonial popup, pre-filled) / Hide. Below: "Not for the website (no consent)", read-only.
//   Published        — what the website shows (active testimonials, manual + verified): Edit / Hide as usual.
//   Private feedback — 1–3★ ratings: WhatsApp the customer, "Mark followed up".
// The customer's text is never editable here.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import AdminActionButton from "../AdminActionButton";
import CustomerName from "../CustomerName";
import { cldImg } from "../../lib/img";

export interface ReviewRow {
  id: string; orderId: string; orderNumber: string; rating: number; text: string; consent: boolean;
  displayName: string; nameEnglish: string; city: string; deliveryDate: string; ratedAt: string; textAt: string | null;
  followedUp?: boolean; followedUpAt?: string | null; followedUpBy?: string; whatsappUrl?: string | null;
}
export interface PublishedTestimonial {
  id: string; name: string; role: string; message: string; rating: number; avatarUrl: string; location: string; isActive: boolean;
  verified?: boolean; orderNumber?: string;
}
type Data = { summary: { average: number | null; rated: number }; counts: { toApprove: number; privateOpen: number; badge: number }; toApprove: ReviewRow[]; noConsent: ReviewRow[]; private: ReviewRow[] };
type Sub = "approve" | "published" | "private";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "Wed, 9 Dec 2026" from "YYYY-MM-DD" (India delivery date). */
function dayDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** Date + time of a timestamp, India time: "9 Dec 2026". */
function shortDate(ts?: string | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
}

function Stars({ n }: { n: number }) {
  return <span role="img" aria-label={`${n} out of 5 stars`} style={{ color: "#f59e0b", fontSize: "15px", letterSpacing: "1px", whiteSpace: "nowrap" }}>{"★".repeat(n)}<span style={{ color: "#d1d5db" }}>{"☆".repeat(5 - n)}</span></span>;
}

const CSS = `
.rvw-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}
.rvw-tab{min-height:40px;padding:8px 14px;border-radius:10px;border:1.5px solid #e5e7eb;background:#fff;color:#374151;font-size:13.5px;font-weight:700;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;gap:6px}
.rvw-tab.on{background:#1a3c2e;border-color:#1a3c2e;color:#d9f99d}
.rvw-tab:focus-visible{outline:2px solid #2d8a4e;outline-offset:2px}
.rvw-pill{min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#ef4444;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box}
.rvw-tab.on .rvw-pill{background:#a3e635;color:#1a3c2e}
.rvw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.rvw-card{border-radius:12px;border:1.5px solid #e9ede4;background:#fff;padding:14px;display:flex;flex-direction:column;gap:8px;min-width:0}
.rvw-text{margin:0;font-size:13.5px;color:#1f2937;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.rvw-meta{font-size:12px;color:#6b7280;line-height:1.5;overflow-wrap:anywhere}
.rvw-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:auto}
.rvw-actions > *{flex:1 1 0}
.rvw-wa{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:6px 12px;border-radius:8px;background:#25d366;color:#fff;font-weight:700;font-size:13px;text-decoration:none;white-space:nowrap}
.rvw-wa:focus-visible{outline:2px solid #2d8a4e;outline-offset:2px}
.rvw-empty{text-align:center;padding:2.2rem 1rem;color:#9ca3af;border:2px dashed #e5e7eb;border-radius:10px;font-size:13px;background:#fff}
@media(max-width:767px){.rvw-grid{grid-template-columns:1fr}.rvw-tab{flex:1 1 auto;justify-content:center}.rvw-wa{min-height:44px}}
`;

export default function ReviewsTab({ apiBase, token, onUnauthorized, testimonials, reloadKey, onApprove, onEditTestimonial, onHideTestimonial, onCounts, toast }: {
  apiBase: string; token: string; onUnauthorized: () => void;
  testimonials: PublishedTestimonial[]; reloadKey: number;
  onApprove: (r: ReviewRow) => void;
  onEditTestimonial: (id: string) => void;
  onHideTestimonial: (id: string) => Promise<void>;
  onCounts: (badge: number) => void;
  toast: (msg: string, ok?: boolean) => void;
}) {
  const [sub, setSub] = useState<Sub>("approve");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const headers = useCallback(() => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" }), [token]);
  // the parent's callbacks change on every render: keep the latest in refs so loading runs only when asked
  const cb = useRef({ onUnauthorized, onCounts });
  useLayoutEffect(() => { cb.current = { onUnauthorized, onCounts }; });

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await fetch(`${apiBase}/api/admin/reviews`, { headers: headers(), cache: "no-store" });
      if (r.status === 401 || r.status === 403) { cb.current.onUnauthorized(); return; }
      if (!r.ok) throw new Error(`Failed (${r.status})`);
      const d: Data = await r.json();
      setData(d); cb.current.onCounts(d.counts.badge);
    } catch (e) { setError((e instanceof Error && e.message) || "Could not load reviews"); }
  }, [apiBase, headers]);
  useEffect(() => { load(); }, [load, reloadKey]);

  async function act(id: string, path: "hide" | "follow-up", done: string) {
    setBusy(id);
    try {
      const r = await fetch(`${apiBase}/api/admin/reviews/${id}/${path}`, { method: "POST", headers: headers() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || `Failed (${r.status})`);
      toast(done); await load();
    } catch (e) { toast(`✗ ${(e instanceof Error && e.message) || "network error"}`, false); }
    finally { setBusy(null); }
  }

  const published = testimonials.filter(t => t.isActive);
  const who = (r: ReviewRow) => (
    <div className="rvw-meta">
      <CustomerName name={r.displayName || "Customer"} english={r.nameEnglish} style={{ color: "#111827", fontWeight: 700 }} />
      {r.city && <> · {r.city}</>}
      <div><span style={{ fontWeight: 700, color: "#2d8a4e" }}>{r.orderNumber}</span>
        {r.deliveryDate && <> · delivered <span translate="no" className="notranslate">{dayDate(r.deliveryDate)}</span></>}
        {r.ratedAt && <> · rated <span translate="no" className="notranslate">{shortDate(r.ratedAt)}</span></>}</div>
    </div>
  );

  return (
    <div>
      <style>{CSS}</style>
      <div style={{ marginBottom: "1.2rem" }}>
        <h1 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#111827", margin: "0 0 4px" }}>Reviews</h1>
        <p style={{ color: "#374151", fontSize: "14px", margin: 0 }} data-review-summary>
          {data === null ? "Loading…" : data.summary.rated === 0 ? "No rated orders yet."
            : <><span style={{ color: "#f59e0b" }}>★</span> <strong>{data.summary.average?.toFixed(1)}</strong> average · <strong>{data.summary.rated}</strong> rated order{data.summary.rated === 1 ? "" : "s"}</>}
        </p>
      </div>

      <div className="rvw-tabs" role="tablist" aria-label="Review lists">
        {([["approve", "To approve", data?.counts.toApprove || 0], ["published", "Published", null], ["private", "Private feedback", data?.counts.privateOpen || 0]] as const).map(([k, label, n]) => (
          <button key={k} type="button" role="tab" aria-selected={sub === k} className={`rvw-tab${sub === k ? " on" : ""}`} onClick={() => setSub(k)}>
            {label}{n ? <span className="rvw-pill" aria-label={`${n} waiting`}>{n}</span> : null}
          </button>
        ))}
      </div>

      {error && <p role="alert" style={{ color: "#dc2626", fontSize: "13px" }}>⚠ {error} <button type="button" onClick={load} style={{ marginLeft: 8 }}>Retry</button></p>}

      {sub === "approve" && data && (
        <>
          {data.toApprove.length === 0 ? <div className="rvw-empty">Nothing to approve right now.</div> : (
            <div className="rvw-grid">
              {data.toApprove.map(r => (
                <div key={r.id} className="rvw-card" data-review-row={r.orderNumber}>
                  <Stars n={r.rating} />
                  <p className="rvw-text">&ldquo;{r.text}&rdquo;</p>
                  {who(r)}
                  <div className="rvw-actions">
                    <AdminActionButton variant="edit" icon="✓" label="Approve" fill disabled={busy === r.id} onClick={() => onApprove(r)} aria-label={`Approve review for ${r.orderNumber}`} />
                    <AdminActionButton variant="danger" icon="🙈" label="Hide" fill disabled={busy === r.id} onClick={() => act(r.id, "hide", "✓ Review hidden")} aria-label={`Hide review for ${r.orderNumber}`} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {data.noConsent.length > 0 && (
            <div style={{ marginTop: "1.6rem" }}>
              <h2 style={{ fontSize: "14px", fontWeight: 800, color: "#374151", margin: "0 0 4px" }}>Not for the website (no consent)</h2>
              <p style={{ fontSize: "12.5px", color: "#6b7280", margin: "0 0 10px" }}>Happy customers who didn&apos;t allow us to show their review. For reading only.</p>
              <div className="rvw-grid">
                {data.noConsent.map(r => (
                  <div key={r.id} className="rvw-card" style={{ background: "#f9fafb" }} data-noconsent-row={r.orderNumber}>
                    <Stars n={r.rating} />
                    <p className="rvw-text">&ldquo;{r.text}&rdquo;</p>
                    {who(r)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {sub === "published" && (
        published.length === 0 ? <div className="rvw-empty">Nothing on the website yet.</div> : (
          <div className="rvw-grid">
            {published.map(t => (
              <div key={t.id} className="rvw-card" data-published-row={t.id}>
                <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                  {t.avatarUrl
                    ? <img src={cldImg(t.avatarUrl, 80, 80)} alt="" loading="lazy" style={{ width: "36px", height: "36px", borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                    : <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: "#dbeafe", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: "#1d4ed8" }}>{(t.name || "?")[0]}</div>}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: "13.5px", overflowWrap: "anywhere" }}>{t.name}</div>
                    <div style={{ fontSize: "12px", color: "#6b7280" }}>{[t.role, t.location].filter(Boolean).join(" · ")}</div>
                  </div>
                </div>
                <Stars n={t.rating || 5} />
                <p className="rvw-text" style={{ display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>&ldquo;{t.message}&rdquo;</p>
                <div className="rvw-meta">{t.verified ? <span style={{ color: "#2d8a4e", fontWeight: 700 }}>✓ Verified order{t.orderNumber ? ` · ${t.orderNumber}` : ""}</span> : "Added by admin"}</div>
                <div className="rvw-actions">
                  <AdminActionButton variant="edit" icon="✏️" label="Edit" fill onClick={() => onEditTestimonial(t.id)} />
                  <AdminActionButton variant="danger" icon="🙈" label="Hide" fill disabled={busy === t.id}
                    onClick={async () => { setBusy(t.id); try { await onHideTestimonial(t.id); await load(); } finally { setBusy(null); } }} />
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {sub === "private" && data && (
        data.private.length === 0 ? <div className="rvw-empty">No private feedback.</div> : (
          <div className="rvw-grid">
            {data.private.map(r => (
              <div key={r.id} className="rvw-card" style={r.followedUp ? { background: "#f9fafb" } : undefined} data-private-row={r.orderNumber}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", alignItems: "center" }}>
                  <Stars n={r.rating} />
                  {r.followedUp && <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#16a34a", background: "#f0fdf4", padding: "2px 8px", borderRadius: "6px" }}>✓ Followed up</span>}
                </div>
                {r.text ? <p className="rvw-text">&ldquo;{r.text}&rdquo;</p> : <p className="rvw-text" style={{ color: "#9ca3af", fontStyle: "italic" }}>No comment, stars only.</p>}
                {who(r)}
                {r.followedUp && (r.followedUpAt || r.followedUpBy) && <div className="rvw-meta">Followed up {shortDate(r.followedUpAt)}{r.followedUpBy ? ` by ${r.followedUpBy}` : ""}</div>}
                <div className="rvw-actions">
                  {r.whatsappUrl
                    ? <a className="rvw-wa" href={r.whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp the customer of ${r.orderNumber}`}>💬 WhatsApp</a>
                    : <span className="rvw-meta" style={{ alignSelf: "center" }}>No phone</span>}
                  {!r.followedUp && <AdminActionButton variant="neutral" icon="✓" label="Mark followed up" fill disabled={busy === r.id} onClick={() => act(r.id, "follow-up", "✓ Marked as followed up")} />}
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
