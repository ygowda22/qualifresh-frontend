"use client";
// Sales dashboard charts: hand-drawn SVG/HTML, no chart library (like the old MiniBarChart).
// Rules: one colour for amounts (QTY); category colours only on product bars (categoryColors.ts); status
// colours only in the donut; bars ≤ 24px with a 4px rounded end and a square baseline; hairline recessive
// grid; text in text colours; hover tooltips. A tap/click on a bar, slice or row is a filter (tap again = off).
import { useEffect, useRef, useState, type ReactNode } from "react";

export const QTY = "#2d8a4e";        // the one data colour
export const QTY_SOFT = "#a9d4b7";   // same hue, lighter: the non-highlighted columns
export const INK = "#111827", INK2 = "#4b5563", INK3 = "#6b7280";
const GRID = "#e5e7eb", SURFACE = "#ffffff";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(e => setW(Math.floor(e[0].contentRect.width)));
    ro.observe(el); setW(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

export function Tip({ x, y, children, width }: { x: number; y: number; children: ReactNode; width: number }) {
  const left = Math.max(4, Math.min(x - 80, width - 164));
  return (
    <div role="tooltip" style={{ position: "absolute", left, top: Math.max(0, y - 8), transform: "translateY(-100%)", width: 160, pointerEvents: "none", zIndex: 5,
      background: "#111827", color: "#fff", borderRadius: 8, padding: "7px 9px", fontSize: 12, lineHeight: 1.45, boxShadow: "0 6px 18px rgba(0,0,0,.18)" }}>
      {children}
    </div>
  );
}

/** Vertical columns from a zero baseline. A click calls onSelect(i); `selected` = the picked bar (others lighter). */
export function ColumnChart({ points, height = 190, format, selected, onSelect, label }: {
  points: { label: string; value: number; tip: ReactNode; aria: string }[]; height?: number; format: (n: number) => string;
  selected?: number | null; onSelect?: (i: number) => void; label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const padL = 44, padB = 22, padT = 8;
  const plotW = Math.max(0, width - padL - 4), plotH = height - padB - padT;
  const max = niceMax(Math.max(...points.map(p => p.value), 0));
  const band = points.length ? plotW / points.length : 0;
  const bw = Math.max(2, Math.min(24, band * 0.62));
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const labelW = Math.max(...points.map(p => p.label.length), 1) * 6.2 + 10; // ≈ width of the longest x label at 10.5px
  const every = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / labelW)))); // x labels that fit
  const picked = selected ?? null;
  return (
    <div ref={ref} style={{ position: "relative", width: "100%" }} onMouseLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={label} style={{ display: "block" }}>
          {ticks.map(t => (
            <g key={t}>
              <line x1={padL} x2={width - 4} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill={INK3}>{format(t)}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const x = padL + i * band + (band - bw) / 2, top = y(p.value), h = padT + plotH - top, r = Math.min(4, bw / 2, h);
            const fill = picked === null || picked === i ? QTY : QTY_SOFT;
            return (
              <g key={i}>
                {p.value > 0 && <path d={`M${x},${padT + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${padT + plotH} Z`}
                  fill={fill} opacity={active === null || active === i ? 1 : 0.7} />}
                {i % every === 0 && <text x={x + bw / 2} y={height - 6} textAnchor="middle" fontSize={10.5} fill={picked === i ? INK : INK3} fontWeight={picked === i ? 700 : 400}>{p.label}</text>}
                <rect x={padL + i * band} y={padT} width={band} height={plotH} fill="transparent" role="button" tabIndex={onSelect ? 0 : -1}
                  aria-label={p.aria} aria-pressed={picked === i}
                  onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
                  onClick={() => { setActive(i); onSelect?.(i); }}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.(i); } }}
                  style={{ cursor: onSelect ? "pointer" : "default", outline: "none" }} />
              </g>
            );
          })}
        </svg>
      )}
      {active !== null && points[active] && <Tip x={padL + active * band + band / 2} y={y(points[active].value)} width={width}>{points[active].tip}</Tip>}
    </div>
  );
}

export interface BarRow { id: string; name: string; label?: ReactNode; value: number; valueText: string; color: string; tip: ReactNode; sub?: ReactNode; search: string; onClick?: () => void; badge?: ReactNode } // label: shown instead of name (e.g. "English · original")

/** Every row (no top-N), highest first, in a fixed-height list with its own scroll and a search box.
 *  Name on its own line, the bar below with one value at its tip, an optional detail line. A row tap
 *  filters the dashboard; `selectedId` = the picked row (other bars fade). The hovered/focused row's
 *  details show in one line UNDER the list (a floating tooltip covered other rows' names). */
export function BarList({ rows, selectedId, height = 250, searchLabel, emptyText = "No sales in this period", toolbar }: {
  rows: BarRow[]; selectedId?: string | null; height?: number; searchLabel: string; emptyText?: string; toolbar?: ReactNode;
}) {
  const [q, setQ] = useState("");
  const [tip, setTip] = useState<number | null>(null);
  const max = Math.max(...rows.map(r => r.value), 0) || 1;
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter(r => r.search.toLowerCase().includes(needle)) : rows;
  return (
    <div onMouseLeave={() => setTip(null)}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <input type="search" className="qfd-field" value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" aria-label={searchLabel}
          style={{ flex: "1 1 140px", minWidth: 0, padding: "6px 10px" }} />
        {toolbar}
      </div>
      <div className="qfd-scroll" style={{ height, overflowY: "auto", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", padding: "3px 4px 0 2px", boxSizing: "border-box" }}>
        {!rows.length ? <p style={{ color: INK3, fontSize: 13, margin: "1rem 0" }}>{emptyText}</p>
          : !shown.length ? <p style={{ color: INK3, fontSize: 13, margin: "1rem 0" }}>Nothing matches “{q.trim()}”.</p>
          : shown.map((r, i) => {
            const on = selectedId === r.id, faded = !!selectedId && !on;
            return (
              <button key={r.id} type="button" onClick={r.onClick} disabled={!r.onClick} aria-pressed={r.onClick ? on : undefined}
                onMouseEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}
                style={{ display: "block", width: "100%", textAlign: "left", background: on ? "#f3f4f6" : "none", border: "none", borderRadius: 8, padding: "5px 6px", cursor: r.onClick ? "pointer" : "default", color: INK, font: "inherit", boxSizing: "border-box" }}>
                <div style={{ fontSize: 12.5, color: on ? INK : INK2, fontWeight: on ? 700 : 400, marginBottom: 3, overflowWrap: "anywhere" }}>{r.label ?? r.name}{r.badge}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ height: 14, width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: r.color, borderRadius: "0 4px 4px 0", opacity: faded ? 0.3 : 1 }} />
                  </div>
                  <span className="notranslate" translate="no" style={{ fontSize: 12.5, fontWeight: 700, color: INK, whiteSpace: "nowrap", minWidth: 56, textAlign: "right" }}>{r.valueText}</span>
                </div>
                {r.sub && <div className="notranslate" translate="no" style={{ fontSize: 11.5, color: INK3, marginTop: 2 }}>{r.sub}</div>}
              </button>
            );
          })}
      </div>
      <div aria-live="polite" className="notranslate" translate="no" style={{ minHeight: 34, marginTop: 6, paddingTop: 6, borderTop: "1px solid #f1f5f9", fontSize: 12, lineHeight: 1.45, color: tip !== null && shown[tip] ? INK2 : INK3 }}>
        {tip !== null && shown[tip] ? shown[tip].tip : "Point at a row for details · tap to filter"}
      </div>
    </div>
  );
}

/** Status donut: segments with 2px surface gaps; legend with counts and % (identity never by colour alone).
 *  A slice or legend row click calls onSelect(key); `selected` = the picked status (others fade). */
export function StatusDonut({ items, total, selected, onSelect }: { items: { key: string; label: string; count: number; color: string }[]; total: number; selected?: string | null; onSelect?: (key: string) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const R = 62, r = 40, C = 74;
  const shown = items.filter(i => i.count > 0);
  let a0 = -Math.PI / 2;
  const gap = shown.length > 1 ? 0.035 : 0;
  const arc = (s: number, e: number) => {
    const p = (rad: number, ang: number) => `${C + rad * Math.cos(ang)},${C + rad * Math.sin(ang)}`;
    const large = e - s > Math.PI ? 1 : 0;
    return `M${p(R, s)} A${R},${R} 0 ${large} 1 ${p(R, e)} L${p(r, e)} A${r},${r} 0 ${large} 0 ${p(r, s)} Z`;
  };
  const op = (k: string) => (selected ? (selected === k ? 1 : 0.3) : active === null || active === k ? 1 : 0.45);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }} onMouseLeave={() => setActive(null)}>
      <svg width={C * 2} height={C * 2} role="img" aria-label="Orders by status" style={{ flexShrink: 0 }}>
        {total === 0 && <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke={GRID} strokeWidth={R - r} />}
        {shown.length === 1 && <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke={shown[0].color} strokeWidth={R - r} opacity={op(shown[0].key)}
          onClick={() => onSelect?.(shown[0].key)} style={{ cursor: onSelect ? "pointer" : "default" }} />}
        {shown.length > 1 && shown.map(it => {
          const sweep = (it.count / total) * Math.PI * 2, s = a0 + gap / 2, e = a0 + sweep - gap / 2; a0 += sweep;
          return <path key={it.key} d={arc(s, Math.max(s + 0.001, e))} fill={it.color} stroke={SURFACE} strokeWidth={0}
            opacity={op(it.key)} onMouseEnter={() => setActive(it.key)} onClick={() => onSelect?.(it.key)} style={{ cursor: onSelect ? "pointer" : "default" }} />;
        })}
        <text x={C} y={C - 2} textAnchor="middle" fontSize={20} fontWeight={800} fill={INK}>{total}</text>
        <text x={C} y={C + 15} textAnchor="middle" fontSize={11} fill={INK3}>orders</text>
      </svg>
      <div style={{ flex: 1, minWidth: 150 }}>
        {items.map(it => {
          const on = selected === it.key;
          return (
            <button key={it.key} type="button" onMouseEnter={() => setActive(it.key)} onClick={() => onSelect?.(it.key)} aria-pressed={on}
              style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "4px 6px", border: "none", borderRadius: 6, font: "inherit", textAlign: "left", cursor: onSelect ? "pointer" : "default",
                background: on ? "#f3f4f6" : active === it.key && !selected ? "#f9fafb" : "transparent", opacity: selected && !on ? 0.6 : 1 }}>
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: it.color, flexShrink: 0 }} />
              <span style={{ flex: 1, fontSize: 13, color: INK2, fontWeight: on ? 700 : 400 }}>{it.label}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: INK }}>{it.count}</span>
              <span style={{ fontSize: 12, color: INK3, width: 44, textAlign: "right" }}>{total ? `${Math.round((it.count / total) * 100)}%` : "—"}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
