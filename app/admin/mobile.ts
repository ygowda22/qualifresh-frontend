// Indian mobile numbers as typed by an admin — same rule as the server (src/utils/phone.ts):
// digits only, a leading +91 / 91 / 0 removed, then 10 digits starting with 6–9.
export function normalizeMobile(text: string): string | null {
  const raw = text.trim();
  if (!/^[+\d\s\-().]*$/.test(raw)) return null;
  let d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}
