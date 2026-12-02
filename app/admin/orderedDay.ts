// Weekday of the day an order was placed (India time, always English), for the admin list and the
// invoice. Built only from the existing helpers — nothing here re-implements date maths.
import { todayIn } from "../lib/deliverySlots";
import { deliveryParts, orderedParts } from "./deliveryFilter";

/** When the order was placed: the admin-entered order date if set, otherwise its creation time. */
export const orderTime = (o: { orderedAt?: string | null; createdAt?: string | null }): string | undefined => o.orderedAt || o.createdAt || undefined;

/** "Monday" — the India-time day the order was placed; "" if there is no valid creation time. */
export function orderedDay(createdAt?: string): string {
  const d = createdAt ? new Date(createdAt) : null;
  if (!d || isNaN(d.getTime())) return "";
  return deliveryParts({ deliveryDate: todayIn("Asia/Kolkata", d) }).day;
}

/** "Monday, 30-11-2026" (same format as the delivery date); just the date if the day is unknown. */
export function orderedDayDate(createdAt?: string): string {
  const day = orderedDay(createdAt), { date } = orderedParts(createdAt);
  return day && date ? `${day}, ${date}` : date;
}
