"use client";
// Customer reviews (Phase 1).
//  • <ReviewPrompt suppressed/> — mounted once in SiteNav (customer pages only; never admin). On the
//    first page that isn't /checkout it asks the server whether one delivered order should be rated now
//    (device tokens from lib/reviewDevice + the login, if any). The server decides everything (switch,
//    Delivered, ≤ 5 India days, once only, latest only) and marks the order as asked.
//    Small, non-blocking: bottom sheet on phones, a card at the bottom right (left of the round mail
//    button, bottoms aligned) on wider screens. Hidden on /checkout and while the cart / WhatsApp / contact popups are open.
//  • <RateOrderDialog/> — the same form from My Orders ("Rate this order").
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { deviceReviewOrders, deviceReviewToken } from "../lib/reviewDevice";

const API = "/backend/api/reviews";
export const REVIEW_MAX = 500;
export const REVIEW_HINT = "How was the freshness? What do you order most?";

export type ReviewRef = { orderId: string } | { orderNumber: string; token: string };
type Prompt = { via: "device" | "account"; orderNumber: string; orderId?: string; dayText: string; items: string[]; more: number };

function loginToken(): string {
  try { return JSON.parse(localStorage.getItem("qf_user") || "null")?.token || ""; } catch { return ""; }
}
type Reply = { code?: string; message?: string; prompt?: Prompt | null };
async function post(path: string, body: unknown): Promise<{ status: number; data: Reply | null }> {
  const t = loginToken();
  const r = await fetch(`${API}/${path}`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify(body) });
  let data: Reply | null = null; try { data = await r.json(); } catch {}
  return { status: r.status, data };
}

// same rule as the server (services/reviews.ts): plain text, no links, no < >
const LINK_RE = /(?:\b[a-z][a-z0-9+.-]*:\/\/|\bwww\.)/i;
const DOMAIN_RE = /\b[a-z0-9-]+\.(?:com|in|net|org|io|ly|xyz|info|biz|app|link|site|online|shop|store|live|club|top|ru|cn|tk|uk)(?![a-z0-9])/;
export function reviewTextProblem(text: string): string {
  if (/[<>]/.test(text)) return "Please remove the < and > signs.";
  if (LINK_RE.test(text) || DOMAIN_RE.test(text)) return "Please remove links or website addresses.";
  return "";
}

/** ★★★★☆ (read-only). */
export function StarsShown({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span role="img" aria-label={`Rated ${rating} out of 5`} style={{ color: "#f59e0b", fontSize: size, letterSpacing: "1px", whiteSpace: "nowrap" }}>
      {"★".repeat(rating)}<span style={{ color: "#d1d5db" }}>{"☆".repeat(5 - rating)}</span>
    </span>
  );
}

const CSS = `
.rv-starrow{display:flex;align-items:center;gap:8px;margin:10px 0 4px}
.rv-stars{display:flex;gap:4px;flex-shrink:0}
.rv-word{font-size:14px;font-weight:700;color:#b45309;white-space:nowrap}
.rv-word.none{font-weight:500;color:#9ca3af;font-size:13px}
.rv-star{width:44px;height:44px;border:none;background:none;font-size:32px;line-height:1;cursor:pointer;color:#d1d5db;padding:0;border-radius:10px;font-family:inherit}
.rv-star.on{color:#f59e0b}
.rv-star:focus-visible,.rv-btn:focus-visible,.rv-x:focus-visible{outline:2px solid #2d8a4e;outline-offset:2px}
.rv-star:disabled{cursor:default}
.rv-ta{width:100%;box-sizing:border-box;font-size:16px;font-family:inherit;line-height:1.45;padding:10px 12px;border:1.5px solid #e5e7eb;border-radius:10px;resize:vertical;min-height:84px;color:#111827;background:#fff;outline:none}
.rv-ta:focus{border-color:#2d8a4e}
.rv-btn{min-height:44px;padding:10px 18px;border-radius:10px;border:none;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit}
.rv-btn.primary{background:#2d8a4e;color:#fff}
.rv-btn.primary:disabled{background:#86efac;cursor:not-allowed}
.rv-btn.quiet{background:#f3f4f6;color:#374151}
.rv-x{position:absolute;top:8px;right:8px;width:44px;height:44px;border:none;background:none;font-size:20px;color:#6b7280;cursor:pointer;border-radius:10px;font-family:inherit}
.rv-x:hover{background:#f3f4f6}
.rv-sheet{position:fixed;z-index:480;background:#fff;box-shadow:0 -8px 32px rgba(0,0,0,.18);font-family:inherit;color:#111827;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;
  left:0;right:0;bottom:0;border-radius:18px 18px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom));max-height:85vh;animation:rvUp .25s ease-out}
/* desktop: to the LEFT of the round mail button (48px at right/bottom 1.5rem; raised to 5.5rem when the
   cart button shows), bottoms aligned */
@media(min-width:768px){.rv-sheet{left:auto;right:calc(1.5rem + 60px);bottom:1.5rem;width:360px;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.18);max-height:calc(100vh - 3rem)}
  .rv-sheet.raised{bottom:5.5rem;max-height:calc(100vh - 7rem)}}
@keyframes rvUp{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}
@media(prefers-reduced-motion:reduce){.rv-sheet{animation:none}}
.rv-dlg-back{position:fixed;inset:0;z-index:700;background:rgba(0,0,0,.45)}
.rv-dlg{position:fixed;z-index:701;background:#fff;box-sizing:border-box;color:#111827;overflow-y:auto;overscroll-behavior:contain;
  left:0;right:0;bottom:0;border-radius:18px 18px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom));max-height:90vh}
@media(min-width:768px){.rv-dlg{left:50%;top:50%;bottom:auto;right:auto;transform:translate(-50%,-50%);width:420px;border-radius:16px;max-height:90vh}}
`;

type Step = "stars" | "more" | "thanks";
/** The word shown next to the stars (index = stars). */
export const STAR_WORDS = ["", "Poor", "Not good", "Okay", "Good", "Excellent"];

/** The form: stars (saved at once, changeable until Send / close) → optional text → thank you.
 *  Shared by the sheet and My Orders. */
export function ReviewForm({ reviewRef, dayText, items, more, via, onSkip, onRated, onClose, focusFirst = true, closeRef }: {
  reviewRef: ReviewRef; dayText: string; items: string[]; more: number; via: "sheet" | "my-orders"; focusFirst?: boolean;
  onSkip?: () => void; onRated?: (rating: number) => void; onClose: () => void;
  closeRef?: { current: (() => void) | null }; // lets a wrapper (backdrop click) close the form the same way as ✕
}) {
  const [step, setStep] = useState<Step>("stars");
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const headRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => { // the non-blocking sheet doesn't take focus when it appears; later steps do
    if (firstRender.current) { firstRender.current = false; if (!focusFirst) return; }
    headRef.current?.focus();
  }, [step, focusFirst]);

  // ✕ / Escape: before a star = Skip; after a star = close, and the stars become final ("done")
  const dismiss = useCallback(() => {
    if (busy) return;
    if (step === "stars") { if (onSkip) onSkip(); else onClose(); return; }
    if (step === "more") post("done", { ref: reviewRef }).catch(() => {});
    onClose();
  }, [busy, step, onSkip, onClose, reviewRef]);
  useEffect(() => { if (closeRef) closeRef.current = dismiss; }, [closeRef, dismiss]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); dismiss(); } };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [dismiss]);

  // first tap saves the rating; another tap (until Send / close) changes it
  async function rate(n: number) {
    if (busy || step === "thanks" || (step === "more" && n === rating)) return;
    const first = step === "stars", prev = rating;
    setBusy(true); setError(""); setRating(n);
    try {
      const r = await post("rate", { ref: reviewRef, rating: n, via });
      if (r.status === 200) { onRated?.(n); if (first) setStep("more"); }
      else if (r.data?.code === "ALREADY_RATED") {
        if (first) setStep("thanks");
        else { setRating(prev); setError("Your rating is already saved and can't be changed now."); }
      } else { setRating(prev); setError(r.data?.message || "Couldn't save your rating. Please try again."); }
    } catch { setRating(prev); setError("Couldn't save your rating. Please check your connection and try again."); }
    finally { setBusy(false); }
  }

  async function send() {
    const problem = reviewTextProblem(text);
    if (problem) { setError(problem); return; }
    setBusy(true); setSending(true); setError("");
    try {
      const r = await post("comment", { ref: reviewRef, text: text.trim(), consent: rating >= 4 && consent });
      if (r.status === 200 || r.data?.code === "ALREADY_SENT") setStep("thanks");
      else setError(r.data?.message || "Couldn't send. Please try again.");
    } catch { setError("Couldn't send. Please check your connection and try again."); }
    finally { setBusy(false); setSending(false); }
  }

  const shown = hover || rating;
  const happy = rating >= 4;
  const heading = step === "more" && rating === 3 ? "What could we do better?" : step === "more" && !happy ? "Sorry! What went wrong?" : null;
  return (
    <div className="qf-touch16">
      <style>{CSS}</style>
      <button type="button" className="rv-x" onClick={dismiss} aria-label={step === "stars" && onSkip ? "Skip" : "Close"}>✕</button>
      {step === "thanks" ? (
        <div style={{ padding: "8px 40px 6px 0" }} aria-live="polite">
          <h2 ref={headRef} tabIndex={-1} style={{ margin: "0 0 6px", fontSize: "17px", fontWeight: 800, outline: "none" }}>Thank you! 🌿</h2>
          <p style={{ margin: 0, fontSize: "14px", color: "#4b5563", lineHeight: 1.5 }}>
            {happy ? "We're glad you enjoyed your order." : "Thanks for telling us. We'll look into it and do better."}
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "14px" }}>
            <button type="button" className="rv-btn quiet" onClick={onClose}>Close</button>
          </div>
        </div>
      ) : (
        <>
          <h2 ref={headRef} tabIndex={-1} style={{ margin: "0 40px 4px 0", fontSize: "16.5px", fontWeight: 800, lineHeight: 1.35, outline: "none" }}>
            {heading ?? <>How was your order of <span translate="no" className="notranslate">{dayText || "your last delivery"}</span>?</>}
          </h2>
          {items.length > 0 && (
            <p style={{ margin: 0, fontSize: "13px", color: "#6b7280", lineHeight: 1.45 }}>
              {items.join(", ")}{more > 0 ? ` +${more} more` : ""}
            </p>
          )}
          <div className="rv-starrow">
            <div className="rv-stars" role="radiogroup" aria-label="Your rating" onPointerLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}, ${STAR_WORDS[n]}`}
                  className={`rv-star${n <= shown ? " on" : ""}`} disabled={busy}
                  onPointerEnter={e => { if (e.pointerType === "mouse") setHover(n); }} onClick={() => rate(n)}>★</button>
              ))}
            </div>
            <span className={`rv-word${shown ? "" : " none"}`} aria-live="polite" data-star-word>{shown ? STAR_WORDS[shown] : "Tap a star"}</span>
          </div>
          {step === "stars" && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginTop: "6px" }}>
              <span style={{ fontSize: "12.5px", color: "#9ca3af" }}>{busy ? "Saving…" : ""}</span>
              {onSkip && <button type="button" className="rv-btn quiet" onClick={dismiss} disabled={busy}>Skip</button>}
            </div>
          )}
          {step === "more" && (
            <div style={{ marginTop: "8px" }}>
              {happy && <p style={{ margin: "0 0 8px", fontSize: "13.5px", color: "#166534", fontWeight: 600 }}>Thank you! Want to tell us more? (optional)</p>}
              <label htmlFor="rv-text" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
                {happy ? "Your review" : heading}
              </label>
              <textarea id="rv-text" className="rv-ta" value={text} maxLength={REVIEW_MAX} rows={3}
                placeholder={happy ? REVIEW_HINT : rating === 3 ? "Tell us what we could do better…" : "Tell us what went wrong…"}
                onChange={e => { setText(e.target.value.slice(0, REVIEW_MAX)); if (error) setError(""); }} />
              <div style={{ textAlign: "right", fontSize: "12px", color: "#9ca3af", marginTop: "2px" }}>{Array.from(text).length}/{REVIEW_MAX}</div>
              {happy && (
                <label style={{ display: "flex", gap: "10px", alignItems: "center", fontSize: "14px", color: "#374151", margin: "4px 0 10px", cursor: "pointer", minHeight: "44px" }}>
                  <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} style={{ width: "20px", height: "20px", accentColor: "#2d8a4e", flexShrink: 0 }} />
                  OK to show my review on the website (first name and city only)
                </label>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: happy ? 0 : "8px" }}>
                <button type="button" className="rv-btn primary" onClick={send} disabled={busy}>{sending ? "Sending…" : "Send"}</button>
              </div>
            </div>
          )}
          {error && <p role="alert" style={{ margin: "8px 0 0", fontSize: "13px", color: "#dc2626" }}>{error}</p>}
        </>
      )}
    </div>
  );
}

/** The automatic sheet. */
export default function ReviewPrompt({ suppressed, raised = false }: { suppressed: boolean; raised?: boolean }) {
  const pathname = usePathname() || "";
  const blockedPage = pathname.startsWith("/checkout") || pathname.startsWith("/admin");
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [open, setOpen] = useState(false);
  const asked = useRef(false);

  useEffect(() => {
    // not while the cart / WhatsApp / contact popup is open: an order shown "asked" must really be seen
    if (blockedPage || suppressed || asked.current) return;
    const timer = setTimeout(async () => {
      asked.current = true; // one question per page load
      try {
        const orders = deviceReviewOrders();
        if (!orders.length && !loginToken()) return; // nothing to ask about on this device
        const r = await post("prompt", { orders });
        if (r.status === 200 && r.data?.prompt) { setPrompt(r.data.prompt); setOpen(true); }
      } catch { /* no sheet */ }
    }, 1200);
    return () => clearTimeout(timer);
  }, [blockedPage, suppressed]);

  if (!prompt || !open || blockedPage || suppressed) return null;
  const reviewRef: ReviewRef = prompt.via === "account" && prompt.orderId
    ? { orderId: prompt.orderId }
    : { orderNumber: prompt.orderNumber, token: deviceReviewToken(prompt.orderNumber) };
  const skip = () => { setOpen(false); post("skip", { ref: reviewRef }).catch(() => {}); };
  return (
    <div className={`rv-sheet${raised ? " raised" : ""}`} role="dialog" aria-modal="false" aria-label="Rate your order" data-review-sheet>
      <ReviewForm reviewRef={reviewRef} dayText={prompt.dayText} items={prompt.items} more={prompt.more} via="sheet"
        onSkip={skip} onClose={() => setOpen(false)} focusFirst={false} />
    </div>
  );
}

/** My Orders → "Rate this order". */
export function RateOrderDialog({ orderId, dayText, items, more, onRated, onClose }: {
  orderId: string; dayText: string; items: string[]; more: number; onRated: (rating: number) => void; onClose: () => void;
}) {
  const closeRef = useRef<(() => void) | null>(null); // backdrop = ✕ (after a star: the rating becomes final)
  return (
    <>
      <div className="rv-dlg-back" onClick={() => (closeRef.current ? closeRef.current() : onClose())} />
      <div className="rv-dlg" role="dialog" aria-modal="true" aria-label="Rate this order" data-review-dialog>
        <style>{CSS}</style>
        <ReviewForm reviewRef={{ orderId }} dayText={dayText} items={items} more={more} via="my-orders" onRated={onRated} onClose={onClose} closeRef={closeRef} />
      </div>
    </>
  );
}
