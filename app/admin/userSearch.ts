// Admin Users tab search: name (original or English), email, or mobile.
// Mobile ignores spaces, dashes, brackets and a +91 / 91 / 0 prefix on either side.

export function mobileDigits(s: unknown): string {
  let d = String(s ?? "").replace(/\D/g, "");
  if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d;
}

export interface SearchableUser { name?: string; nameEnglish?: string; email?: string; phone?: string }

export function matchesUser(u: SearchableUser, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [u.name, u.nameEnglish, u.email].some(v => String(v ?? "").toLowerCase().includes(q));
  if (text) return true;
  // only a phone-like query (digits, spaces, + - ( ) .) searches mobiles, so "customer1" never matches a phone
  if (!/^[\d\s+\-().]+$/.test(q)) return false;
  let qd = q.replace(/\D/g, "");
  if (/^\+?\s*91\b|^\+?91[\s\-.]/.test(q) || (qd.length > 10 && qd.startsWith("91"))) qd = qd.replace(/^91/, "");
  else if (qd.length === 11 && qd.startsWith("0")) qd = qd.slice(1);
  if (!qd) return true; // just "+91" or "-" typed so far: nothing to narrow by yet
  return mobileDigits(u.phone).includes(qd);
}
