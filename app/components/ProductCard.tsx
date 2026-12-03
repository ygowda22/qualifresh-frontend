"use client";
// The product card for every product listing: Home grid, Products grid and the My Account wishlist.
// One file, three variants. Each variant keeps that page's current look and behaviour exactly
// (markup, classes and styles moved here unchanged). Click handlers stay in the pages.
//
// Differences kept on purpose (as on main, 02-12-2026):
//   home     — inline styles + page's .lift class; <h3> name; size label line always rendered;
//              16px cart icon; ordering off → "Ordering paused"; Out of Stock button when stock === 0.
//   products — .p-card* classes (PRODUCTS_CARD_CSS); <p> name; size label only if set; category falls
//              back to the raw key; 15px cart icon; ordering off → "WhatsApp Order" link;
//              Out of Stock button when available === false or stock === 0.
//   wishlist — compact .up-wish-card (WISHLIST_CARD_CSS); no category, no "/kg"; ❤️ removes;
//              "+ Add to Cart" (adds one each click, no − / +); Out of Stock button when stock === 0.
// The out-of-stock label + image fade is the shared rule from lib/stock for all three.
import type { CSSProperties } from "react";
import { siteConfig } from "../../src/config/site";
import { cldImg } from "../lib/img";
import { isOutOfStock, OutOfStockLabel, OUT_OF_STOCK_IMG_STYLE } from "../lib/stock";

export interface ProductCardProduct {
  _id: string; name: string; price: number; imageUrl?: string; category: string;
  quantityLabel?: string; available?: boolean; stock?: number; priceUnit?: string;
}

/** Card CSS for the Products page — included in that page's <style> at the same place as before. */
export const PRODUCTS_CARD_CSS = `
        .p-card{background:#fff;border-radius:13px;border:1px solid #e9ede4;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.05);display:flex;flex-direction:column;transition:transform .25s cubic-bezier(.4,0,.2,1),box-shadow .25s cubic-bezier(.4,0,.2,1);}
        .p-card:hover{transform:translateY(-5px);box-shadow:0 16px 40px rgba(0,0,0,.14);}
        .p-card-img-wrap{aspect-ratio:4/3;overflow:hidden;position:relative;flex-shrink:0;}
        .p-card-img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .45s;background:linear-gradient(135deg,#f0fdf4,#dcfce7);}
        .p-card:hover .p-card-img{transform:scale(1.08);}
        .p-card-overlay{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.2) 0%,transparent 55%);pointer-events:none;}
        .p-wish-btn{position:absolute;top:8px;right:8px;background:rgba(255,255,255,0.92);border:none;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px;box-shadow:0 1px 4px rgba(0,0,0,.15);transition:transform .15s;padding:0;}
        .p-wish-btn:hover{transform:scale(1.15);}
        .p-card-body{padding:0.85rem 0.95rem;display:flex;flex-direction:column;flex:1;}
        .p-card-cat{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.7px;margin-bottom:3px;}
        .p-card-name{font-size:13.5px;font-weight:700;color:#111827;margin:0 0 3px;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}
        .p-card-qty{font-size:11.5px;color:#9ca3af;margin:0 0 9px;}
        .p-card-price{font-weight:800;color:#1a3c2e;font-size:18px;margin:0 0 9px;}
        .p-card-actions{min-height:42px;display:flex;align-items:stretch;margin-top:auto;}
        .p-add-btn{width:100%;min-height:38px;font-size:13px;border:none;border-radius:8px;background:#2d8a4e;color:#fff;font-weight:700;cursor:pointer;transition:background .2s;display:flex;align-items:center;justify-content:center;gap:6px;padding:6px 8px;}
        .p-add-btn:hover:not(:disabled){background:#1f6b3a;}
        .p-add-btn:disabled{background:#f3f4f6;color:#9ca3af;cursor:not-allowed;}
        .p-qty-ctrl{display:flex;align-items:center;justify-content:space-between;background:#f0fdf4;border-radius:8px;padding:0 8px;border:1.5px solid #86efac;width:100%;}
        .p-qty-btn{width:28px;height:28px;border:none;border-radius:6px;cursor:pointer;font-weight:800;font-size:16px;line-height:1;transition:background .2s;flex-shrink:0;}
        .p-qty-minus{background:#2d8a4e;color:#fff;}
        .p-qty-minus:hover{background:#1f6b3a;}
        .p-qty-plus{background:#2d8a4e;color:#fff;}
        .p-qty-plus:hover{background:#1f6b3a;}
        .p-qty-val{font-weight:800;font-size:15px;color:#166534;min-width:24px;text-align:center;}
`;

/** Card CSS for the My Account wishlist — included in that page's <style> at the same place as before. */
export const WISHLIST_CARD_CSS = `
        .up-wish-card{border:1.5px solid #e9ede4;border-radius:13px;overflow:hidden;transition:box-shadow .2s,border-color .2s;background:#fff;}
        .up-wish-card:hover{box-shadow:0 6px 24px rgba(0,0,0,.1);border-color:#b6d6c2;}
`;

function CartSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
    </svg>
  );
}

const PER_KG_STYLE: CSSProperties = { fontSize: "10px", fontWeight: 400, color: "#9ca3af" };

type GridProps = {
  product: ProductCardProduct;
  /** category name from the page's category list (undefined if unknown) */
  categoryLabel: string | undefined;
  categoryColor: string | undefined;
  qty: number;
  wished: boolean;
  onToggleWish: () => void;
  onAdd: () => void;
  onRemove: () => void;
  cartEnabled: boolean;
  /** this card is hovered (hover state stays in the page, as before) */
  hovered: boolean;
  onHover: (id: string | null) => void;
  /** first row: load the image eagerly */
  eager: boolean;
  /** entrance animation, page-specific */
  animation: string;
};

type Props =
  | ({ variant: "home" | "products" } & GridProps)
  | { variant: "wishlist"; product: ProductCardProduct; onRemoveWish: () => void; onAdd: () => void };

export default function ProductCard(props: Props) {
  if (props.variant === "wishlist") return <WishlistCard {...props} />;
  if (props.variant === "products") return <ProductsCard {...props} />;
  return <HomeCard {...props} />;
}

function HomeCard({ product: p, categoryLabel, categoryColor, qty, wished, onToggleWish, onAdd, onRemove, cartEnabled, hovered, onHover, eager, animation }: GridProps) {
  const soldOut = isOutOfStock(p);
  return (
    <div className="lift"
      style={{ background: "#fff", borderRadius: "13px", border: "1px solid #e9ede4", overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,.05)", animation, display: "flex", flexDirection: "column" }}
      onMouseEnter={() => onHover(p._id)} onMouseLeave={() => onHover(null)}>
      <div className="prod-img" style={{ aspectRatio: "4/3", overflow: "hidden", position: "relative", flexShrink: 0 }}>
        {p.imageUrl && p.imageUrl.startsWith("http") ? (
          <img src={cldImg(p.imageUrl, 480)} alt={p.name} loading={eager ? undefined : "lazy"}
            style={{ width: "100%", height: "100%", objectFit: "cover", transition: "transform .45s", transform: hovered ? "scale(1.08)" : "scale(1)", ...(soldOut ? OUT_OF_STOCK_IMG_STYLE : {}) }} />
        ) : (
          <div style={{ width: "100%", height: "100%", background: "linear-gradient(135deg,#f0fdf4,#dcfce7)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "52px", ...(soldOut ? OUT_OF_STOCK_IMG_STYLE : {}) }}>🥬</div>
        )}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg,rgba(0,0,0,.2) 0%,transparent 55%)" }} />
        {soldOut && <OutOfStockLabel />}
        <button onClick={(e) => { e.stopPropagation(); onToggleWish(); }}
          title={wished ? "Remove from wishlist" : "Add to wishlist"}
          style={{ position: "absolute", top: "8px", right: "8px", background: "rgba(255,255,255,0.92)", border: "none", borderRadius: "50%", width: "30px", height: "30px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "16px", boxShadow: "0 1px 4px rgba(0,0,0,.15)", transition: "transform .15s", padding: 0 }}
          onMouseEnter={e => (e.currentTarget.style.transform = "scale(1.15)")}
          onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}>
          {wished ? "❤️" : "🤍"}
        </button>
      </div>
      <div style={{ padding: "0.85rem 0.95rem", display: "flex", flexDirection: "column", flex: 1 }}>
        <span style={{ fontSize: "10px", color: categoryColor || "#6b7280", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.7px" }}>{categoryLabel}</span>
        <h3 className="prod-name" style={{ margin: "4px 0 3px", fontSize: "13.5px", fontWeight: 700, color: "#111827", lineHeight: 1.3, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const }}>{p.name}</h3>
        <p style={{ fontSize: "11.5px", color: "#9ca3af", marginBottom: "9px" }}>{p.quantityLabel}</p>
        <p style={{ fontWeight: 800, color: "#1a3c2e", fontSize: "18px", marginBottom: "9px" }}>₹{p.price}{p.priceUnit === "per_kg" && <span style={PER_KG_STYLE}> /kg</span>}</p>
        <div style={{ minHeight: "42px", display: "flex", alignItems: "stretch", marginTop: "auto" }}>
          {!cartEnabled ? (
            <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb", fontSize: "12px", color: "#9ca3af", fontWeight: 500 }}>
              Ordering paused
            </div>
          ) : p.stock === 0 ? (
            <button disabled
              style={{ width: "100%", minHeight: "38px", padding: "6px 8px", fontSize: "13px", background: "#f3f4f6", color: "#9ca3af", border: "none", borderRadius: "8px", cursor: "not-allowed", fontWeight: 700, fontFamily: "inherit" }}>
              Out of Stock
            </button>
          ) : qty > 0 ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#f0fdf4", borderRadius: "8px", padding: "0 8px", border: "1.5px solid #86efac", width: "100%" }}>
              <button onClick={onRemove}
                style={{ background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "6px", width: "28px", height: "28px", cursor: "pointer", fontSize: "16px", fontWeight: 800, flexShrink: 0 }}>−</button>
              <span style={{ fontWeight: 800, color: "#166534", fontSize: "15px" }}>{qty}</span>
              <button onClick={onAdd}
                style={{ background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "6px", width: "28px", height: "28px", cursor: "pointer", fontSize: "16px", fontWeight: 800, flexShrink: 0 }}>+</button>
            </div>
          ) : (
            <button onClick={onAdd}
              style={{ width: "100%", minHeight: "38px", padding: "6px 8px", fontSize: "13px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: 700, fontFamily: "inherit", transition: "background .2s", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
              <CartSvg size={16} /> Add to Cart
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ProductsCard({ product: p, categoryLabel, categoryColor, qty, wished, onToggleWish, onAdd, onRemove, cartEnabled, hovered, onHover, eager, animation }: GridProps) {
  const inStock = p.available !== false && p.stock !== 0;
  const soldOut = isOutOfStock(p);
  return (
    <div className="p-card"
      style={{ animation }}
      onMouseEnter={() => onHover(p._id)} onMouseLeave={() => onHover(null)}>
      <div className="p-card-img-wrap">
        {p.imageUrl && p.imageUrl.startsWith("http") ? (
          <img src={cldImg(p.imageUrl, 480)} alt={p.name} loading={eager ? undefined : "lazy"} className="p-card-img"
            style={{ transform: hovered ? "scale(1.08)" : "scale(1)", ...(soldOut ? OUT_OF_STOCK_IMG_STYLE : {}) }} />
        ) : (
          <div className="p-card-img" style={{ display: "flex", alignItems: "center", justifyContent: "center", fontSize: "52px", ...(soldOut ? OUT_OF_STOCK_IMG_STYLE : {}) }}>🥬</div>
        )}
        <div className="p-card-overlay" />
        {soldOut && <OutOfStockLabel />}
        <button className="p-wish-btn"
          onClick={(e) => { e.stopPropagation(); onToggleWish(); }}
          title={wished ? "Remove from wishlist" : "Add to wishlist"}>
          {wished ? "❤️" : "🤍"}
        </button>
      </div>
      <div className="p-card-body">
        <span className="p-card-cat" style={{ color: categoryColor || "#6b7280" }}>
          {categoryLabel || p.category}
        </span>
        <p className="p-card-name">{p.name}</p>
        {p.quantityLabel && <p className="p-card-qty">{p.quantityLabel}</p>}
        <p className="p-card-price">₹{p.price}{p.priceUnit === "per_kg" && <span style={PER_KG_STYLE}> /kg</span>}</p>
        <div className="p-card-actions">
          {!cartEnabled ? (
            <a href={`https://wa.me/${siteConfig.whatsapp}?text=${encodeURIComponent(`Hi! I'd like to order: ${p.name} — ₹${p.price}`)}`}
              target="_blank" rel="noreferrer"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", padding: "7px", background: "#25d366", color: "#fff", borderRadius: "8px", textAlign: "center", textDecoration: "none", fontSize: "12.5px", fontWeight: 700 }}>
              WhatsApp Order
            </a>
          ) : !inStock ? (
            <button className="p-add-btn" disabled>
              Out of Stock
            </button>
          ) : qty > 0 ? (
            <div className="p-qty-ctrl">
              <button className="p-qty-btn p-qty-minus" onClick={onRemove}>−</button>
              <span className="p-qty-val">{qty}</span>
              <button className="p-qty-btn p-qty-plus" onClick={onAdd}>+</button>
            </div>
          ) : (
            <button className="p-add-btn" onClick={onAdd}>
              <CartSvg size={15} /> Add to Cart
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function WishlistCard({ product: p, onRemoveWish, onAdd }: { product: ProductCardProduct; onRemoveWish: () => void; onAdd: () => void }) {
  return (
    <div className="up-wish-card">
      <div style={{ height: "120px", overflow: "hidden", background: isOutOfStock(p) ? "#fff" : "#f0fdf4", position: "relative" }}>
        {p.imageUrl && p.imageUrl.startsWith("http")
          ? <img src={cldImg(p.imageUrl, 400)} alt={p.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", ...(isOutOfStock(p) ? OUT_OF_STOCK_IMG_STYLE : {}) }} />
          : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "40px", ...(isOutOfStock(p) ? OUT_OF_STOCK_IMG_STYLE : {}) }}>🥬</div>
        }
        {isOutOfStock(p) && <OutOfStockLabel />}
        <button onClick={onRemoveWish} title="Remove from wishlist"
          style={{ position: "absolute", top: "7px", right: "7px", width: "28px", height: "28px", borderRadius: "50%", background: "#fff", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px", boxShadow: "0 2px 8px rgba(0,0,0,.18)" }}>
          ❤️
        </button>
      </div>
      <div style={{ padding: "10px 12px" }}>
        <p style={{ fontSize: "12.5px", fontWeight: 700, color: "#111827", margin: "0 0 4px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</p>
        {p.quantityLabel && <p style={{ fontSize: "11px", color: "#9ca3af", margin: "0 0 4px" }}>{p.quantityLabel}</p>}
        <p style={{ fontSize: "14px", fontWeight: 800, color: "#2d8a4e", margin: "0 0 8px" }}>₹{p.price}</p>
        <button onClick={() => p.stock !== 0 && onAdd()} disabled={p.stock === 0}
          style={{ width: "100%", padding: "7px", borderRadius: "7px", border: "none", background: p.stock === 0 ? "#f3f4f6" : "#2d8a4e", color: p.stock === 0 ? "#9ca3af" : "#fff", cursor: p.stock === 0 ? "not-allowed" : "pointer", fontSize: "12px", fontWeight: 700, fontFamily: "inherit" }}>
          {p.stock === 0 ? "Out of Stock" : "+ Add to Cart"}
        </button>
      </div>
    </div>
  );
}
