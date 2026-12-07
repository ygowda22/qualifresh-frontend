"use client";
// One popup style for the whole admin: centred card (560px, or the wide 720px version) with a header
// (title, optional subtitle, ✕), a body that scrolls and a footer that stays at the bottom; the same
// backdrop everywhere; full-screen below 768px. Product / User / Farm / Testimonial / Category forms
// and the dashboard lists render through <AdminDialog>. The order panels and the invoice preview keep
// their own open/close logic and only use the frame classes (DIALOG_CSS: adm-root, adm-panel, …).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export const DIALOG_CSS = `
.adm-root{position:fixed;inset:0;z-index:900}
.adm-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.5);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
.adm-panel{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:var(--adm-w,min(560px,92vw));height:var(--adm-h,auto);max-height:90vh;
  background:#fff;border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.25);outline:none;overscroll-behavior:contain;box-sizing:border-box}
.adm-panel.wide{--adm-w:min(720px,94vw);top:5vh;transform:translateX(-50%)}
.adm-head{display:flex;gap:10px;align-items:flex-start;padding:18px 22px 14px;border-bottom:1px solid #f1f5f9;flex-shrink:0}
.adm-title{margin:0;font-size:17px;font-weight:800;color:#111827;outline:none;overflow-wrap:anywhere}
.adm-sub{font-size:12.5px;color:#6b7280;margin-top:3px;overflow-wrap:anywhere}
.adm-x{background:none;border:none;font-size:20px;line-height:1;color:#6b7280;cursor:pointer;width:36px;height:36px;border-radius:8px;flex-shrink:0;margin:-4px -6px 0 auto;font-family:inherit}
.adm-x:hover{background:#f3f4f6}
.adm-body{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:16px 22px}
.adm-foot{flex-shrink:0;border-top:1px solid #e5e7eb;padding:12px 22px calc(12px + env(safe-area-inset-bottom));background:#fff}
.adm-actions{display:flex;gap:10px;justify-content:flex-end;align-items:center;flex-wrap:wrap}
.adm-btn{padding:10px 20px;border-radius:9px;font-size:13.5px;font-weight:700;cursor:pointer;border:none;font-family:inherit;white-space:nowrap;background:#f3f4f6;color:#374151}
.adm-btn.primary{background:#2d8a4e;color:#fff;padding:10px 24px}
.adm-btn.primary:disabled{background:#86efac;opacity:.7}
.adm-btn.danger{background:#fef2f2;color:#ef4444}
.adm-btn:disabled{cursor:not-allowed}
.adm-x:focus-visible,.adm-btn:focus-visible{outline:2px solid #2d8a4e;outline-offset:2px}
.adm-ask{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.adm-ask>span{flex:1;font-size:13.5px;font-weight:700;color:#111827}
@media(min-width:768px){
  /* the phone keyboard-follow style (inline top/height) only applies to the full-screen view */
  .adm-panel{top:50%!important;bottom:auto!important;height:var(--adm-h,auto)!important}
  .adm-panel.wide{top:5vh!important}
}
@media(max-width:767px){
  .adm-panel,.adm-panel.wide{top:0;bottom:0;left:0;right:0;transform:none;width:100vw;height:auto;max-height:none;border-radius:0;box-shadow:none}
  .adm-head{padding:14px 16px 12px}
  .adm-body{padding:14px 16px}
  .adm-foot{padding:12px 16px calc(12px + env(safe-area-inset-bottom))}
  .adm-actions>.adm-btn{flex:1 1 0}
  .adm-actions>.adm-btn.primary{flex:2 1 0}
}
@media(max-width:767px),(pointer:coarse){
  .adm-x{width:44px;height:44px}
  .adm-btn{min-height:44px;font-size:15px}
}
`;

/** Follows the visual viewport (phone keyboard) so the footer stays visible; used in the full-screen view only. */
export function useViewportFit() {
  const [vv, setVv] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    const on = () => { if (v) setVv({ top: v.offsetTop, height: v.height }); };
    v?.addEventListener("resize", on); v?.addEventListener("scroll", on); on();
    return () => { v?.removeEventListener("resize", on); v?.removeEventListener("scroll", on); };
  }, []);
  return vv ? { top: vv.top, height: vv.height } : {};
}

type Props = {
  title: ReactNode;
  /** accessible name when the title is not plain text */
  label?: string;
  subtitle?: ReactNode;
  onClose: () => void;
  /** the form's value: if it differs from the value at open, closing asks "Discard changes?" first */
  watch?: unknown;
  /** while saving, closing is blocked */
  busy?: boolean;
  wide?: boolean;
  /** own width (e.g. "min(640px,94vw)"); full-screen below 768px regardless */
  width?: string;
  footer?: (requestClose: () => void) => ReactNode;
  closeLabel?: string;
  children: ReactNode;
};

export default function AdminDialog({ title, label, subtitle, onClose, watch, busy = false, wide, width, footer, closeLabel = "Close", children }: Props) {
  const [initial] = useState(() => JSON.stringify(watch ?? null));
  const dirty = watch !== undefined && JSON.stringify(watch) !== initial;
  const [ask, setAsk] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const fit = useViewportFit();

  function requestClose() {
    if (busy) return;
    if (dirty) setAsk(true); else onClose();
  }
  // latest values for the document listener
  const escRef = useRef<() => void>(() => {});
  useLayoutEffect(() => { escRef.current = () => { if (ask) setAsk(false); else requestClose(); }; });

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const html = document.documentElement, body = document.body;
    const prev = [html.style.overflow, body.style.overflow];
    html.style.overflow = "hidden"; body.style.overflow = "hidden";
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); escRef.current(); } };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = prev[0]; body.style.overflow = prev[1];
      back?.focus?.();
    };
  }, []);

  function onKeyDown(e: React.KeyboardEvent) { // Tab stays inside the popup
    if (e.key !== "Tab" || !panelRef.current) return;
    const f = [...panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]):not([type="file"]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]')].filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  const style = { ...fit, ...(width ? { "--adm-w": width } : {}) } as CSSProperties;
  return (
    <div className="adm-root" role="presentation">
      <style>{DIALOG_CSS}</style>
      <div className="adm-backdrop" onClick={requestClose} data-dialog-backdrop />
      <div ref={panelRef} className={`adm-panel${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={label ? undefined : "adm-title"} aria-label={label}
        onKeyDown={onKeyDown} style={style} data-admin-dialog>
        <div className="adm-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="adm-title" ref={titleRef} tabIndex={-1} className="adm-title">{title}</h2>
            {subtitle && <div className="adm-sub">{subtitle}</div>}
          </div>
          <button type="button" className="adm-x" onClick={requestClose} aria-label={closeLabel}>✕</button>
        </div>
        <div className="adm-body">{children}</div>
        {footer && (
          <div className="adm-foot">
            {ask ? (
              <div role="alertdialog" aria-label="Discard changes?" className="adm-ask">
                <span>Discard changes?</span>
                <button type="button" className="adm-btn" onClick={() => setAsk(false)} autoFocus>Keep editing</button>
                <button type="button" className="adm-btn danger" onClick={onClose}>Discard</button>
              </div>
            ) : footer(requestClose)}
          </div>
        )}
      </div>
    </div>
  );
}
