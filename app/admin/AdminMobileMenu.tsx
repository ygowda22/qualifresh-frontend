"use client";
// Admin navigation on phones (768px and below — the same breakpoint as the old top tab bar; the
// desktop/tablet sidebar is untouched). A top bar (logo, current page, ☰) opens a slide-in drawer in
// the customer website's mobile-menu style: green header with logo + ✕, one row per page with icon +
// name, Logout at the bottom. ✕, tapping outside or Escape closes it; the page behind doesn't scroll.
import { useEffect, useRef } from "react";

export interface AdminNavItem { id: string; icon: string; label: string; }

interface Props {
  items: readonly AdminNavItem[];
  current: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (id: string) => void;
  onLogout: () => void;
  reviewBadge: number; // Reviews: items waiting (count on the row, red dot on ☰)
}

const CSS = `
.amm-bar{display:none}
@media(max-width:768px){
  .amm-bar{display:flex;align-items:center;gap:10px;position:sticky;top:0;z-index:200;min-height:56px;padding:8px 10px 8px 12px;box-sizing:border-box;background:linear-gradient(90deg,#0a1f12,#1a3c2e);border-bottom:1px solid rgba(255,255,255,0.1)}
}
.amm-title{flex:1;min-width:0;color:#fff;font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.amm-burger{position:relative;width:44px;height:44px;flex-shrink:0;display:flex;align-items:center;justify-content:center;border:none;border-radius:10px;background:rgba(255,255,255,0.1);color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:0}
.amm-burger:focus-visible,.amm-x:focus-visible,.amm-row:focus-visible,.amm-logout:focus-visible{outline:2px solid #a3e635;outline-offset:2px}
.amm-dot{position:absolute;top:8px;right:8px;width:9px;height:9px;border-radius:50%;background:#ef4444;box-shadow:0 0 0 2px #14301f}
.amm-backdrop{position:fixed;inset:0;z-index:600;background:rgba(0,0,0,0.45);animation:ammFade .2s ease}
.amm-panel{position:fixed;top:0;left:0;bottom:0;z-index:601;width:min(300px,86vw);background:#fff;display:flex;flex-direction:column;box-shadow:4px 0 24px rgba(0,0,0,0.2);animation:ammIn .22s cubic-bezier(.4,0,.2,1)}
.amm-head{flex-shrink:0;display:flex;align-items:center;gap:12px;padding:1.2rem 1.2rem 1rem 1.4rem;background:linear-gradient(135deg,#1a3c2e 0%,#2d8a4e 100%)}
.amm-x{margin-left:auto;flex-shrink:0;width:36px;height:36px;border:none;border-radius:50%;background:rgba(255,255,255,0.15);color:#fff;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.amm-nav{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
.amm-row{display:flex;align-items:center;gap:14px;width:100%;padding:15px 1.4rem;border:none;border-bottom:1px solid #f3f4f6;background:none;color:#1a3c2e;font-size:14.5px;font-weight:600;text-align:left;cursor:pointer;font-family:inherit;box-sizing:border-box}
.amm-row[aria-current="page"]{background:#f0fdf4;color:#2d8a4e;font-weight:800;box-shadow:inset 3px 0 0 #2d8a4e}
.amm-icon{font-size:18px;width:26px;text-align:center;flex-shrink:0}
.amm-badge{margin-left:auto;display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#ef4444;color:#fff;font-size:11px;font-weight:800;line-height:1;box-sizing:border-box}
.amm-foot{flex-shrink:0;padding:1rem 1.4rem calc(1rem + env(safe-area-inset-bottom,0px));border-top:1px solid #e5e7eb}
.amm-logout{width:100%;padding:13px;border-radius:10px;border:1.5px solid #fecaca;background:#fef2f2;color:#dc2626;cursor:pointer;font-weight:700;font-size:14px;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:8px}
@keyframes ammIn{from{transform:translateX(-100%)}to{transform:none}}
@keyframes ammFade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.amm-panel,.amm-backdrop{animation:none}}
`;

export default function AdminMobileMenu({ items, current, open, onOpenChange, onSelect, onLogout, reviewBadge }: Props) {
  const burgerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const currentLabel = items.find(i => i.id === current)?.label || "";
  const waiting = reviewBadge > 0;

  // open: focus ✕, lock the page behind, Escape/Tab handling; close: focus back on ☰
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) { wasOpen.current = false; burgerRef.current?.focus(); }
      return;
    }
    wasOpen.current = true;
    const html = document.documentElement, body = document.body;
    const prev = { html: html.style.overflow, body: body.style.overflow };
    html.style.overflow = "hidden"; body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onOpenChange(false); return; }
      if (e.key !== "Tab" || !panelRef.current) return;
      const f = Array.from(panelRef.current.querySelectorAll<HTMLElement>("button:not([disabled])"));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    // the drawer is phone-only: if the window grows past the breakpoint, close it
    const mq = window.matchMedia("(max-width: 768px)");
    const onMq = () => { if (!mq.matches) onOpenChange(false); };
    document.addEventListener("keydown", onKey);
    mq.addEventListener?.("change", onMq);
    return () => {
      html.style.overflow = prev.html; body.style.overflow = prev.body;
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener?.("change", onMq);
    };
  }, [open, onOpenChange]);

  return (
    <>
      <style>{CSS}</style>
      <div className="amm-bar" data-admin-mobile-bar>
        <img src="/logo.webp" alt="QualiFresh" style={{ height: "34px", width: "auto", objectFit: "contain", borderRadius: "8px", background: "#fff", padding: "2px", flexShrink: 0 }} />
        <span className="amm-title" data-admin-page-name>{currentLabel}</span>
        <button ref={burgerRef} type="button" className="amm-burger" onClick={() => onOpenChange(true)}
          aria-label={waiting ? `Open menu, ${reviewBadge} review${reviewBadge === 1 ? "" : "s"} waiting` : "Open menu"}
          aria-haspopup="dialog" aria-expanded={open} aria-controls="admin-mobile-menu">
          ☰{waiting && <span className="amm-dot" data-admin-menu-dot aria-hidden="true" />}
        </button>
      </div>

      {open && (
        <>
          <div className="amm-backdrop" data-admin-menu-backdrop onClick={() => onOpenChange(false)} />
          <div ref={panelRef} id="admin-mobile-menu" className="amm-panel" role="dialog" aria-modal="true" aria-label="Admin menu" data-admin-menu>
            <div className="amm-head">
              <img src="/logo.webp" alt="QualiFresh" style={{ height: "40px", width: "auto", objectFit: "contain", borderRadius: "8px", background: "#fff", padding: "2px" }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: "16px", color: "#fff" }}>QualiFresh</div>
                <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.65)" }}>Admin Panel</div>
              </div>
              <button ref={closeRef} type="button" className="amm-x" onClick={() => onOpenChange(false)} aria-label="Close menu">✕</button>
            </div>
            <nav className="amm-nav" aria-label="Admin pages">
              {items.map(item => (
                <button key={item.id} type="button" className="amm-row" data-admin-menu-item={item.id}
                  aria-current={item.id === current ? "page" : undefined}
                  onClick={() => { onSelect(item.id); onOpenChange(false); }}>
                  <span className="amm-icon" aria-hidden="true">{item.icon}</span>
                  {item.label}
                  {item.id === "reviews" && waiting && (
                    <span className="amm-badge" aria-label={`${reviewBadge} waiting`}>{reviewBadge > 99 ? "99+" : reviewBadge}</span>
                  )}
                </button>
              ))}
            </nav>
            <div className="amm-foot">
              <button type="button" className="amm-logout" data-admin-menu-logout onClick={() => { onOpenChange(false); onLogout(); }}>🚪 Logout</button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
