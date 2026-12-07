// Admin-only display of a customer's name: "English · original" (English bold, original grey) when the
// English name differs, else the name once. The English name comes from the server (nameEnglish:
// admin correction → stored at order time → converted for display); empty = show the original only.
import type { CSSProperties } from "react";

const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

/** true when there is an English name worth showing next to the original. */
export function hasEnglishName(name: string | null | undefined, english: string | null | undefined): boolean {
  const e = (english || "").trim();
  return !!e && norm(e) !== norm(name || "");
}

/** Text for admin search boxes: matches either name. */
export function nameSearchText(name: string | null | undefined, english: string | null | undefined): string {
  return `${name || ""} ${english || ""}`;
}

/** Plain text "English · original" (titles, tooltips, chips). */
export function nameText(name: string | null | undefined, english: string | null | undefined): string {
  return hasEnglishName(name, english) ? `${(english || "").trim()} · ${name}` : String(name || "");
}

export default function CustomerName({ name, english, style, originalStyle }: {
  name: string | null | undefined; english: string | null | undefined;
  style?: CSSProperties;          // the English (or only) name
  originalStyle?: CSSProperties;  // the grey original
}) {
  if (!hasEnglishName(name, english)) return <span style={style}>{name}</span>;
  return (
    <span>
      <span style={{ fontWeight: 700, ...style }}>{(english || "").trim()}</span>
      <span style={{ color: "#6b7280", fontWeight: 400, ...originalStyle }}> · {name}</span>
    </span>
  );
}
