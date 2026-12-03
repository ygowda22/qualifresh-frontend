// Category names, icons and colours: the built-in list (src/config/site) with the admin's
// edits from /api/categories applied on top (overrides of built-in ones + custom extras).
// Used by the Products page and the My Account wishlist, so both show the same labels.
import { siteConfig } from "../../src/config/site";

export type Category = { key: string; label: string; icon: string; color: string };

export function mergeCategoryData(data: any[]): Category[] {
  if (!data || !Array.isArray(data) || data.length === 0) return siteConfig.categories;
  const overrides: Record<string, any> = {};
  const customs: Category[] = [];
  for (const c of data) {
    if (c.isCustom) {
      customs.push({ key: c.key, label: c.label, icon: c.icon, color: c.color });
    } else {
      overrides[c.key] = { label: c.label, icon: c.icon, color: c.color };
    }
  }
  const base = siteConfig.categories.map(c => {
    const ov = overrides[c.key];
    if (!ov) return c;
    return { ...c, label: ov.label ?? c.label, icon: ov.icon ?? c.icon, color: ov.color ?? c.color };
  });
  const extras = customs.filter(c => !base.find((b: any) => b.key === c.key));
  return [...base, ...extras];
}
