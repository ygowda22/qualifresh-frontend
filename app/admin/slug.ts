// Product slug (URL key) rules for the admin product form.

/** "  Baby Spinach (Palak) 250g " → "baby-spinach-palak-250g": lowercase, accents dropped, anything
 *  that isn't a-z / 0-9 becomes one hyphen, no hyphen at either end. */
export function slugify(text: string): string {
  return String(text || "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The product (other than the one being edited) that already uses this slug, if any. */
export function slugOwner<T extends { _id?: string; slug?: string }>(slug: string, products: T[], editingId?: string): T | undefined {
  const s = String(slug || "").trim().toLowerCase();
  if (!s) return undefined;
  return products.find(p => String(p._id) !== String(editingId ?? "") && String(p.slug || "").trim().toLowerCase() === s);
}
