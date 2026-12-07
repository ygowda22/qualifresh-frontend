// One colour per product CATEGORY on the sales dashboard (product bars + the category key).
// The 8 hues are the dataviz skill's validated categorical palette, in its fixed slot order (light mode,
// white surface): every neighbouring pair passes the colour-blind check (worst ΔE 11.8). Not every pair
// of the 8 can be told apart by everyone, so colour is never the only clue: each bar keeps its product
// name, and the tooltip and the key name the category.
// Owner's rule (06-12-2026): Sprouts shares Microgreens' colour, Herbs Pots shares Fresh Herbs'.
// The weakest hue (orange, close to red/green for some colour-blind readers) goes to the smallest
// category. A category added later gets neutral grey until it is given a slot here.
export const CATEGORY_SLOTS: { color: string; keys: string[] }[] = [
  { color: "#257de0", keys: ["other"] },                    // 1 blue    · Vegetables
  { color: "#f47230", keys: ["grain"] },                    // 2 orange  · Grains & Ghee
  { color: "#00b894", keys: ["microgreen", "sprout"] },     // 3 aqua    · Microgreens + Sprouts
  { color: "#f2a600", keys: ["fruit"] },                    // 4 yellow  · Fruits
  { color: "#ee7fac", keys: ["lettuce---salad-greens"] },   // 5 magenta · Lettuce & Salad Greens
  { color: "#008a17", keys: ["leafy"] },                    // 6 green   · Leafy Greens
  { color: "#6a4ce2", keys: ["herb", "herbs-pots"] },       // 7 violet  · Fresh Herbs + Herbs Pots
  { color: "#ec4647", keys: ["mushroom"] },                 // 8 red     · Mushrooms
];
export const UNSLOTTED = "#9ca3af";

const byKey = new Map(CATEGORY_SLOTS.flatMap((s, i) => s.keys.map(k => [k, { color: s.color, slot: i }] as const)));
export const categoryColor = (key: string) => byKey.get(key)?.color ?? UNSLOTTED;
/** Key order: slot order (shared colours side by side), then categories without a slot. */
export const categorySlot = (key: string) => byKey.get(key)?.slot ?? CATEGORY_SLOTS.length;
