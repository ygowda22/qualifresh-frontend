"use client";
// Sales dashboard charts: hand-drawn SVG/HTML, no chart library (like the old MiniBarChart).
// Rules: one colour for quantities/amounts (QTY); status colours only in the donut; bars ≤ 24px with a
// 4px rounded end and a square baseline; hairline recessive grid; text in text colours; hover/tap tooltips.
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

/** Vertical columns from a zero baseline. `highlight` = index drawn in the full colour (others lighter). */
export function ColumnChart({ points, height = 190, format, highlight, label }: {
  points: { label: string; value: number; tip: ReactNode }[]; height?: number; format: (n: number) => string; highlight?: number | null; label: string;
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
  return (
    <div ref={ref} style={{ position: "relative", width: "100%" }} onMouseLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label} style={{ display: "block" }}>
          {ticks.map(t => (
            <g key={t}>
              <line x1={padL} x2={width - 4} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill={INK3}>{format(t)}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const x = padL + i * band + (band - bw) / 2, top = y(p.value), h = padT + plotH - top, r = Math.min(4, bw / 2, h);
            const fill = highlight === undefined || highlight === null || highlight === i ? QTY : QTY_SOFT;
            return (
              <g key={i}>
                {p.value > 0 && <path d={`M${x},${padT + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${padT + plotH} Z`}
                  fill={fill} opacity={active === null || active === i ? 1 : 0.55} />}
                {i % every === 0 && <text x={x + bw / 2} y={height - 6} textAnchor="middle" fontSize={10.5} fill={INK3}>{p.label}</text>}
                <rect x={padL + i * band} y={padT} width={band} height={plotH} fill="transparent"
                  onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} style={{ cursor: "pointer" }} />
              </g>
            );
          })}
        </svg>
      )}
      {active !== null && points[active] && <Tip x={padL + active * band + band / 2} y={y(points[active].value)} width={width}>{points[active].tip}</Tip>}
    </div>
  );
}

/** Horizontal bars for long names: name on its own line, the bar below, one value at the tip. Rows can be tapped. */
export function HBarList({ rows, emptyText = "No sales in this period" }: {
  rows: { id: string; name: string; value: number; valueText: string; tip: ReactNode; onClick?: () => void; title?: string }[]; emptyText?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const [top, setTop] = useState(0);
  const show = (i: number, el: HTMLElement) => { setActive(i); setTop(el.offsetTop); };
  const max = Math.max(...rows.map(r => r.value), 0) || 1;
  if (!rows.length) return <p style={{ color: INK3, fontSize: 13, margin: "1rem 0" }}>{emptyText}</p>;
  return (
    <div ref={ref} style={{ position: "relative" }} onMouseLeave={() => setActive(null)}>
      {rows.map((r, i) => (
        <button key={r.id} type="button" onClick={r.onClick} onMouseEnter={e => show(i, e.currentTarget)} onFocus={e => show(i, e.currentTarget)} onBlur={() => setActive(null)}
          title={r.title} disabled={!r.onClick}
          style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: "5px 0", cursor: r.onClick ? "pointer" : "default", color: INK, font: "inherit" }}>
          <div style={{ fontSize: 12.5, color: INK2, marginBottom: 3, overflowWrap: "anywhere" }}>{r.name}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ height: 14, width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: QTY, borderRadius: "0 4px 4px 0", opacity: active === null || active === i ? 1 : 0.55 }} />
            </div>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: INK, whiteSpace: "nowrap", minWidth: 56, textAlign: "right" }}>{r.valueText}</span>
          </div>
        </button>
      ))}
      {active !== null && rows[active] && <Tip x={Math.min(width - 90, 160)} y={top + 4} width={width}>{rows[active].tip}</Tip>}
    </div>
  );
}

/** Status donut: segments with 2px surface gaps; legend with counts and % (identity never by colour alone). */
export function StatusDonut({ items, total }: { items: { key: string; label: string; count: number; color: string }[]; total: number }) {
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
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }} onMouseLeave={() => setActive(null)}>
      <svg width={C * 2} height={C * 2} role="img" aria-label="Orders by status" style={{ flexShrink: 0 }}>
        {total === 0 && <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke={GRID} strokeWidth={R - r} />}
        {shown.length === 1 && <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke={shown[0].color} strokeWidth={R - r} />}
        {shown.length > 1 && shown.map(it => {
          const sweep = (it.count / total) * Math.PI * 2, s = a0 + gap / 2, e = a0 + sweep - gap / 2; a0 += sweep;
          return <path key={it.key} d={arc(s, Math.max(s + 0.001, e))} fill={it.color} stroke={SURFACE} strokeWidth={0}
            opacity={active === null || active === it.key ? 1 : 0.45} onMouseEnter={() => setActive(it.key)} onClick={() => setActive(it.key)} style={{ cursor: "pointer" }} />;
        })}
        <text x={C} y={C - 2} textAnchor="middle" fontSize={20} fontWeight={800} fill={INK}>{total}</text>
        <text x={C} y={C + 15} textAnchor="middle" fontSize={11} fill={INK3}>orders</text>
      </svg>
      <div style={{ flex: 1, minWidth: 150 }}>
        {items.map(it => (
          <div key={it.key} onMouseEnter={() => setActive(it.key)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 6px", borderRadius: 6, background: active === it.key ? "#f3f4f6" : "transparent" }}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: it.color, flexShrink: 0 }} />
            <span style={{ flex: 1, fontSize: 13, color: INK2 }}>{it.label}</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: INK }}>{it.count}</span>
            <span style={{ fontSize: 12, color: INK3, width: 44, textAlign: "right" }}>{total ? `${Math.round((it.count / total) * 100)}%` : "—"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
