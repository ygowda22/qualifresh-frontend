"use client";
// The offer lines every page shows, worded the same everywhere, from admin → Store Info.
import { useStoreInfo, freeDeliveryText, freeMicrogreensText } from "../lib/storeInfo";

/** "Free delivery from ₹500" */
export function FreeDeliveryText() {
  return <>{freeDeliveryText(useStoreInfo())}</>;
}

/** "Free microgreens from ₹1500" */
export function FreeMicrogreensText() {
  return <>{freeMicrogreensText(useStoreInfo())}</>;
}
