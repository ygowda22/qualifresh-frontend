// Out-of-stock look on product cards: ONE rule and ONE style for every product listing
// (Home, Products, My Account wishlist), so the pages can't differ.
// In stock → no label. Out of stock → red "Out of Stock" label on the image + faded image.
// This only decides the label and the fade; each page's Add to Cart button keeps its own logic.
import type { CSSProperties } from "react";

/** Out of stock = stock is 0 (or the product is marked unavailable). Same products the
 *  cards' Add to Cart buttons already treat as out of stock. */
export function isOutOfStock(p: { stock?: number | null; available?: boolean }): boolean {
  return p.available === false || p.stock === 0;
}

/** Faded product image (image only — not the label or the wishlist heart). */
export const OUT_OF_STOCK_IMG_STYLE: CSSProperties = { opacity: 0.6, filter: "grayscale(50%)" };

/** The red "Out of Stock" label, bottom-right on the card image (same look as before). */
export function OutOfStockLabel() {
  return (
    <div data-stock-label style={{ position: "absolute", bottom: "8px", right: "8px", background: "rgba(220,38,38,.9)", color: "#fff", fontSize: "10px", padding: "2px 8px", borderRadius: "8px", fontWeight: 600 }}>
      Out of Stock
    </div>
  );
}
