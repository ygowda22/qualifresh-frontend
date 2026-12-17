"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { siteConfig } from "../../src/config/site";
import { fetchAndMergeCart, saveAndClearCart, saveCartToBackend } from "../lib/cartSync";
import { useCart } from "../context/CartContext";
import { cldImg } from "../lib/img";
import { useDeliverySlots, slotValue, slotOptionText, slotPayload, slotValueText, isSlotError } from "../lib/deliverySlots";
import { useOrderingEnabled, refreshOrderingEnabled, isOrderingPausedResponse, ORDERING_PAUSED_MESSAGE, ORDERING_PAUSED_BANNER, PAUSED_BANNER_STYLE } from "../lib/storeSettings";
import { rememberReviewOrder } from "../lib/reviewDevice";
import ReviewPrompt from "./ReviewPrompt";
import { useStoreInfo, refreshStoreInfo, deliveryCostFor, setStoreInfoLocal, isDeliveryChangedResponse, DELIVERY_CHANGED_MESSAGE } from "../lib/storeInfo";

interface Props { activePage?: "about-us" | "our-farms" | "products" | "contact"; }
interface Product { _id: string; name: string; price: number; slug: string; imageUrl?: string; category: string; quantityLabel?: string; stock?: number; }

const PRICES_CHANGED_MSG = "Some prices have changed. Please review your cart.";

function CartSvg() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" /></svg>;
}
function UserSvg() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>;
}
function WhatsAppIcon({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>;
}

export default function SiteNav({ activePage }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  // Hydration guard — dynamic values (cart, user) come from localStorage and must
  // only be read on the client. Until mounted, we render static defaults so that
  // SSR output matches the initial client render and hydration succeeds.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  // Products (for search + cart display)
  const [products, setProducts] = useState<Product[]>([]);

  // Cart state — global context (hydrates from localStorage immediately; no refresh reset)
  const { cart: rawCart, setCart, addToCart, removeFromCart } = useCart();
  const cart = mounted ? rawCart : {};
  const [showCart, setShowCart] = useState(false);
  // Store ordering switch (server, shared reader). OFF → no Add, cart button / floating cart /
  // drawer / WhatsApp popup hidden, amber banner. Carts are kept.
  const cartEnabled = useOrderingEnabled();
  // A submit answered "ordering paused" (503): keep the drawer or popup that shows the message
  // open until the customer closes it.
  const [pausedHit, setPausedHit] = useState<"drawer" | "popup" | null>(null);

  // Checkout flow (step 1 = cart, step 2 = form, step 3 = payment, step 4 = confirmed)
  const [cartStep, setCartStep] = useState<1 | 2 | 3 | 4>(1);
  const [payMethod, setPayMethod] = useState<"cod" | "upi" | "card">("cod");
  const [ckName, setCkName] = useState("");
  const [ckEmail, setCkEmail] = useState("");
  const [ckPhone, setCkPhone] = useState("");
  const [ckAddress, setCkAddress] = useState("");
  const [ckCity, setCkCity] = useState("Pune");
  const [ckSlot, setCkSlot] = useState(""); // "wednesday|2026-12-02" — fixed key + date, never the visible text
  const [ckNotes, setCkNotes] = useState("");
  const [ckLoading, setCkLoading] = useState(false);
  const [ckOrderNum, setCkOrderNum] = useState("");
  const [ckError, setCkError] = useState("");

  // WhatsApp order — fully separate from the email checkout state above.
  const [waPopupOpen, setWaPopupOpen] = useState(false);
  const [waName, setWaName] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [waAddress, setWaAddress] = useState("");
  const [waCity, setWaCity] = useState("Pune");
  const [waSlot, setWaSlot] = useState(""); // "" until the customer picks one (key + date)
  const [waLoading, setWaLoading] = useState(false);
  const [waError, setWaError] = useState("");

  // Contact support modal (global — replaces mailto FAB on all pages)
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactMobile, setContactMobile] = useState("");
  const [contactMsg, setContactMsg] = useState("");
  const [contactSending, setContactSending] = useState(false);
  const [contactSent, setContactSent] = useState(false);
  const [contactError, setContactError] = useState("");

  function closeContactModal() {
    setShowContactModal(false); setContactName(""); setContactEmail("");
    setContactMobile(""); setContactMsg(""); setContactSent(false); setContactError("");
  }

  // User
  const [user, setUser] = useState<{ id?: string; name: string; email: string; token: string; phone?: string } | null>(() => {
    if (typeof window === "undefined") return null;
    try { const u = localStorage.getItem("qf_user"); return u ? JSON.parse(u) : null; } catch { return null; }
  });

  // Mobile slide-in menu (handles both guest and logged-in)
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [profileExpanded, setProfileExpanded] = useState(false);

  // Desktop user dropdown — state-controlled so it stays open through the click
  const [dropOpen, setDropOpen] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);

  // Search
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  // Login modal
  const [showLogin, setShowLogin] = useState(false);
  const [authTab, setAuthTab] = useState<"login" | "register" | "forgot">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPass, setAuthPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showPass2, setShowPass2] = useState(false);
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPass2, setRegPass2] = useState("");
  const [authError, setAuthError] = useState("");
  const [emailFieldError, setEmailFieldError] = useState("");
  const [passwordFieldError, setPasswordFieldError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  // ── Fetch products (also used to refresh live stock for the cart) ───────────
  function refreshProducts() {
    return fetch("/backend/api/products")
      .then(r => r.json())
      .then(d => {
        const prods = Array.isArray(d) ? d : [];
        setProducts(prods);
        try {
          const cache = JSON.stringify(prods.map((p: Product) => ({ _id: p._id, name: p.name, price: p.price, slug: p.slug })));
          localStorage.setItem("qf_products_cache", cache);
          window.dispatchEvent(new StorageEvent("storage", { key: "qf_products_cache", newValue: cache }));
        } catch { }
      })
      .catch(() => { });
  }
  useEffect(() => { refreshProducts(); }, []);

  // Re-check live stock whenever the cart is opened, so admin stock changes
  // (e.g. 0 → back in stock) aren't shown stale from the initial page-load fetch.
  useEffect(() => { if (showCart) refreshProducts(); }, [showCart]);

  // Re-check live stock whenever the user searches, so navbar search suggestions
  // never show stale stock from the initial page-load fetch.
  useEffect(() => {
    if (search.trim().length <= 1) return;
    const t = setTimeout(() => { refreshProducts(); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  // ── Load user + cart + settings from localStorage ───────────────────────────
  useEffect(() => {
    const load = () => {
      try {
        const u = localStorage.getItem("qf_user");
        setUser(u ? JSON.parse(u) : null);
      } catch { /* ignore */ }
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);

  // ── Open login modal when other components request it ──────────────────────
  useEffect(() => {
    const handler = () => { setShowLogin(true); setAuthTab("login"); };
    window.addEventListener("qf:open-login", handler);
    return () => window.removeEventListener("qf:open-login", handler);
  }, []);

  // ── Close search on outside click ──────────────────────────────────────────
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ── Close dropdown on route change ────────────────────────────────────────
  useEffect(() => { setDropOpen(false); }, [pathname]);

  // ── Close desktop dropdown on outside click ────────────────────────────────
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setDropOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ── Backend cart sync (logged-in users only) ─────────────────────────────────
  // On mount: restore cart from backend so a refresh never loses server-side state
  useEffect(() => {
    if (!user?.token) return;
    fetch("/backend/api/users/cart", { headers: { Authorization: `Bearer ${user.token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.cart && typeof d.cart === "object" && Object.keys(d.cart).length > 0) setCart(d.cart as Record<string, number>); })
      .catch(() => { });
  }, [user?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  // On every cart change: persist to backend so it survives cross-device/cross-browser refresh
  const prevCartRef = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!user?.token) return;
    if (JSON.stringify(cart) === JSON.stringify(prevCartRef.current)) return;
    prevCartRef.current = cart;
    saveCartToBackend(user.token, cart).catch(() => { });
  }, [cart, user?.token]); // eslint-disable-line react-hooks/exhaustive-deps
  // addToCart / removeFromCart / setCart come from CartContext

  const cartItems = products.filter(p => (cart[p._id] || 0) > 0);
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = cartItems.reduce((s, p) => s + p.price * cart[p._id], 0);
  const storeInfo = useStoreInfo(); // admin → Store Info (defaults while loading / on error)
  // opening the cart or the WhatsApp popup re-reads Store Info, so the charge shown is the current one
  useEffect(() => { if (showCart || waPopupOpen) refreshStoreInfo(); }, [showCart, waPopupOpen]);
  const deliveryCost = deliveryCostFor(cartTotal, storeInfo);
  const grandTotal = cartTotal + deliveryCost;
  const hasOutOfStockItem = cartItems.some(p => p.stock === 0);

  function removeItemFromCart(id: string) {
    const updated = { ...cart };
    delete updated[id];
    setCart(updated);
  }

  // The server rejected the order because prices changed (409 PRICES_CHANGED): show the current
  // prices so the cart re-totals and the customer can review and send again.
  function applyCurrentPrices(items: { productId: string; price: number }[] | undefined) {
    if (!Array.isArray(items)) return;
    setProducts(prev => prev.map(p => { const u = items.find(i => i.productId === p._id); return u ? { ...p, price: u.price } : p; }));
  }

  // ── Guest details (localStorage only) ─────────────────────────────────────
  // Persists across sessions for guests ONLY, shared by the email checkout form and the
  // WhatsApp popup. Never read/written while logged in, and never cleared on logout.
  interface GuestDetails { fullName: string; mobileNumber: string; address: string; city: string }
  const GUEST_DETAILS_KEY = "qf_guest_details";
  function loadGuestDetails(): GuestDetails {
    try {
      const raw = localStorage.getItem(GUEST_DETAILS_KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* fall through to defaults */ }
    return { fullName: "", mobileNumber: "", address: "", city: "Pune" };
  }
  function saveGuestDetails(d: GuestDetails) {
    try { localStorage.setItem(GUEST_DETAILS_KEY, JSON.stringify(d)); } catch { /* ignore */ }
  }

  // Persist guest edits back to localStorage as they type — only while logged out. Skips the
  // untouched/default state so a fresh mount never overwrites previously saved guest details
  // with blanks before the form has had a chance to load them.
  useEffect(() => {
    if (user) return;
    if (!ckName && !ckPhone && !ckAddress && ckCity === "Pune") return;
    saveGuestDetails({ fullName: ckName, mobileNumber: ckPhone, address: ckAddress, city: ckCity });
  }, [ckName, ckPhone, ckAddress, ckCity, user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (user) return;
    if (!waName && !waPhone && !waAddress && waCity === "Pune") return;
    saveGuestDetails({ fullName: waName, mobileNumber: waPhone, address: waAddress, city: waCity });
  }, [waName, waPhone, waAddress, waCity, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const ckPhoneClean = ckPhone.replace(/\s+/g, "").replace(/^(\+91|91)/, "");
  const ckPhoneValid = /^[6-9]\d{9}$/.test(ckPhoneClean);
  const ckCanSubmit = ckName.trim() !== "" && ckPhone.trim() !== "" && ckPhoneValid && ckAddress.trim() !== "";

  function closeCart() { setShowCart(false); setCartStep(1); setCkError(""); }

  // Ordering turned OFF: close the cart drawer (unless it shows a just-placed order) and the
  // WhatsApp popup — except while they show the "ordering paused" answer to a submit.
  useEffect(() => {
    if (cartEnabled || pausedHit) return;
    if (cartStep !== 4) closeCart();
    setWaPopupOpen(false);
  }, [cartEnabled, pausedHit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if ((pausedHit === "drawer" && !showCart) || (pausedHit === "popup" && !waPopupOpen)) setPausedHit(null);
  }, [pausedHit, showCart, waPopupOpen]);

  // Delivery dates: recomputed from today (India time) each time a form opens
  const ckDelivery = useDeliverySlots(showCart && (cartStep === 2 || cartStep === 3));
  const waDelivery = useDeliverySlots(waPopupOpen);
  // cart-drawer checkout pre-selects the earliest date; the WhatsApp popup keeps "Select delivery slot"
  useEffect(() => { const s = ckDelivery.slots; if (s.length && !s.some(x => slotValue(x) === ckSlot)) setCkSlot(slotValue(s[0])); }, [ckDelivery.slots]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (waSlot && !waDelivery.slots.some(x => slotValue(x) === waSlot)) setWaSlot(""); }, [waDelivery.slots]); // eslint-disable-line react-hooks/exhaustive-deps
  function openCheckout() {
    refreshProducts();
    if (user) {
      // Logged in — always override with the account's own data, ignoring whatever is
      // currently in these fields (e.g. leftover guest details), never localStorage.
      setCkName(user.name);
      setCkEmail(user.email);

      fetch("/backend/api/users/profile", { headers: { Authorization: `Bearer ${user.token}` } })
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d?.user?.phone) setCkPhone(d.user.phone); })
        .catch(() => {});

      fetch("/backend/api/users/addresses", { headers: { Authorization: `Bearer ${user.token}` } })
        .then(r => r.ok ? r.json() : null)
        .then(d => {
          const addresses: { line1: string; city: string }[] = Array.isArray(d?.addresses) ? d.addresses : [];
          if (addresses.length > 0) {
            setCkAddress(addresses[0].line1);
            setCkCity(addresses[0].city);
          }
        })
        .catch(() => {});
    } else {
      // Guest — always override with saved guest details, ignoring whatever is currently in
      // these fields (e.g. leftover profile data from before a logout), never the backend.
      const g = loadGuestDetails();
      setCkName(g.fullName);
      setCkEmail(""); // not part of saved guest details — never carry over a previous account's email
      setCkPhone(g.mobileNumber);
      setCkAddress(g.address);
      setCkCity(g.city);
    }
    setCartStep(2);
  }

  // Always re-fetches the current identity from the server right before an order is placed —
  // never trusts cached name/email/phone/address from localStorage, React state, or the
  // checkout form, so switching between guest and a logged-in user (or between accounts)
  // can never leak the previous identity into a new order. Returns null if the token is no
  // longer valid (e.g. expired session), in which case the caller must treat this as a guest.
  async function fetchFreshIdentity(token: string): Promise<{ id: string; name: string; email: string; phone: string; address: string; city: string } | null> {
    try {
      const rp = await fetch("/backend/api/users/profile", { headers: { Authorization: `Bearer ${token}` } });
      if (!rp.ok) return null;
      const dp = await rp.json();
      if (!dp?.user?.id) return null;

      let address = "", city = "Pune";
      try {
        const ra = await fetch("/backend/api/users/addresses", { headers: { Authorization: `Bearer ${token}` } });
        if (ra.ok) {
          const da = await ra.json();
          const addresses: { line1: string; city: string }[] = Array.isArray(da?.addresses) ? da.addresses : [];
          if (addresses.length > 0) { address = addresses[0].line1; if (addresses[0].city) city = addresses[0].city; }
        }
      } catch { /* no saved address on file — caller/popup handles the empty case */ }

      return { id: dp.user.id, name: dp.user.name, email: dp.user.email, phone: dp.user.phone || "", address, city };
    } catch { return null; }
  }

  async function placeOrder() {
    if (ckLoading || !ckCanSubmit) return;
    if (hasOutOfStockItem) { setCkError("Remove out-of-stock items from your cart to proceed."); return; }
    setCkError(""); setCkLoading(true);
    try {
      const items = cartItems.map(p => ({ productId: p._id, name: p.name, slug: p.slug, quantity: cart[p._id], price: p.price }));

      // Always re-fetch the current identity from the server right before building the
      // payload — never use cached user/ckName/ckEmail/ckPhone/ckAddress — so a stale
      // previous identity can never leak into a new order after switching accounts.
      const fresh = user ? await fetchFreshIdentity(user.token) : null;
      const userId          = fresh ? fresh.id : undefined;
      const identityName    = fresh ? fresh.name    : ckName;
      const identityEmail   = fresh ? fresh.email   : ckEmail;
      const identityPhone   = fresh ? fresh.phone   : ckPhone;
      const identityAddress = fresh ? fresh.address : ckAddress;
      const identityCity    = fresh ? fresh.city    : ckCity;

      const r = await fetch("/backend/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json", ...(user?.token ? { Authorization: `Bearer ${user.token}` } : {}) },
        body: JSON.stringify({ items, subtotal: cartTotal, deliveryCharge: deliveryCost, total: grandTotal, deliveryAddress: identityAddress, city: identityCity, ...slotPayload(ckSlot, ckDelivery.slots), notes: ckNotes, guestName: identityName, guestEmail: identityEmail, guestPhone: identityPhone, userId }),
      });
      const d = await r.json();
      if (isOrderingPausedResponse(r.status, d)) { setPausedHit("drawer"); setCkError(d.message || ORDERING_PAUSED_MESSAGE); refreshOrderingEnabled(); return; } // cart kept
      if (r.status === 409 && d.code === "PRICES_CHANGED") { applyCurrentPrices(d.items); setCkError(PRICES_CHANGED_MSG); return; }
      if (isDeliveryChangedResponse(r.status, d)) { setStoreInfoLocal(d.storeInfo); setCkError(d.message || DELIVERY_CHANGED_MESSAGE); return; } // Store Info changed: new totals shown, customer confirms again
      if (isSlotError(d.code)) { ckDelivery.recompute(); setCkError(d.message); setCartStep(2); return; } // date passed: dates refresh
      if (!r.ok) { setCkError(d.message || "Order failed. Please try again."); return; }
      fetch(`/backend/api/orders/${d._id}/notify`, { method: "POST", headers: { "Content-Type": "application/json" } }).catch(() => { });
      setCkOrderNum(d.orderNumber);
      setCartStep(4);
      setCart({});
      try { rememberReviewOrder(d.orderNumber, d.reviewToken); } catch { /* reviews only: never affects the order */ }
    } catch { setCkError("Network error. Please try again."); }
    finally { setCkLoading(false); }
  }

  // Saves a WhatsApp-sourced order via the dedicated /api/whatsapp-order endpoint, then opens
  // WhatsApp using the URL the backend returns — never redirects before that response lands.
  // Fully separate from placeOrder()/the email flow: own loading/error state, own route.
  async function saveWhatsAppOrderAndRedirect(vals: { name: string; email: string; phone: string; address: string; city: string; deliverySlot: string; userId?: string }) {
    if (waLoading) return;
    if (hasOutOfStockItem) { setWaError("Remove out-of-stock items from your cart to proceed."); return; }
    setWaError(""); setWaLoading(true);
    try {
      const items = cartItems.map(p => ({ productId: p._id, name: p.name, slug: p.slug, quantity: cart[p._id], price: p.price }));
      const r = await fetch("/backend/api/whatsapp-order", {
        method: "POST", headers: { "Content-Type": "application/json", ...(user?.token ? { Authorization: `Bearer ${user.token}` } : {}) },
        body: JSON.stringify({ items, subtotal: cartTotal, deliveryCharge: deliveryCost, total: grandTotal, address: vals.address, city: vals.city, ...slotPayload(vals.deliverySlot, waDelivery.slots), name: vals.name, email: vals.email, phone: vals.phone, userId: vals.userId }),
      });
      const d = await r.json();
      if (isOrderingPausedResponse(r.status, d)) { setPausedHit("popup"); setWaError(d.message || ORDERING_PAUSED_MESSAGE); refreshOrderingEnabled(); return; } // cart kept
      if (r.status === 409 && d.code === "PRICES_CHANGED") { applyCurrentPrices(d.items); setWaError(PRICES_CHANGED_MSG); return; }
      if (isDeliveryChangedResponse(r.status, d)) { setStoreInfoLocal(d.storeInfo); setWaError(d.message || DELIVERY_CHANGED_MESSAGE); return; } // Store Info changed: new totals shown, customer confirms again
      if (isSlotError(d.code)) { waDelivery.recompute(); setWaSlot(""); setWaError(d.message); return; } // pick again
      if (!r.ok) { setWaError(d.message || "Order failed. Please try again."); return; }
      window.open(d.whatsappMessageUrl, "_blank");
      setCart({});
      setWaPopupOpen(false);
      closeCart();
      try { rememberReviewOrder(d.orderNumber, d.reviewToken); } catch { /* reviews only: never affects the order */ }
    } catch { setWaError("Network error. Please try again."); }
    finally { setWaLoading(false); }
  }

  // Entry point for the WhatsApp-order button. Always opens the small popup (never the
  // multi-step email form) — pre-filled from the account profile when logged in, or from
  // saved guest details otherwise — since a delivery slot must always be actively chosen.
  async function placeWhatsAppOrder() {
    if (waLoading) return;
    // A delivery slot must always be actively chosen (never auto-assigned), so the popup
    // now always opens — even for a logged-in user whose identity is fully known — since
    // slot selection has no other place to happen.
    if (user) {
      // Always re-fetch — never use the cached user/ckName/ckEmail state — so a stale
      // previous identity can never leak into a new WhatsApp order.
      const fresh = await fetchFreshIdentity(user.token);
      const name = fresh?.name || "", phone = fresh?.phone || "", address = fresh?.address || "", city = fresh?.city || "Pune";
      setWaName(name); setWaPhone(phone); setWaAddress(address); setWaCity(city); setWaSlot("");
      setWaError(""); setWaPopupOpen(true);
      return;
    }
    // Guest — auto-fill from previously saved guest details (never touched while logged in)
    const g = loadGuestDetails();
    setWaName(g.fullName); setWaPhone(g.mobileNumber); setWaAddress(g.address); setWaCity(g.city); setWaSlot("");
    setWaError(""); setWaPopupOpen(true);
  }

  const waPhoneClean = waPhone.replace(/\s+/g, "").replace(/^(\+91|91)/, "");
  const waPhoneValid = /^[6-9]\d{9}$/.test(waPhoneClean);
  const waCanSubmit = waName.trim() !== "" && waPhone.trim() !== "" && waPhoneValid && waCity.trim() !== "" && waSlot.trim() !== "";

  async function submitWaPopup() {
    if (!waCanSubmit) return;
    // Always re-fetch identity right here at submit time — never trust what was resolved
    // when the popup opened — consistent with the same rule applied to the email flow.
    // For a logged-in user, name/email come from the verified account (never the editable
    // popup fields); phone/address/city/slot stay as entered in the popup either way.
    const fresh = user ? await fetchFreshIdentity(user.token) : null;
    await saveWhatsAppOrderAndRedirect({
      name: fresh ? fresh.name : waName,
      email: fresh ? fresh.email : "",
      phone: waPhone, address: waAddress, city: waCity, deliverySlot: waSlot,
      userId: fresh ? fresh.id : undefined,
    });
  }

  // ── Search suggestions ───────────────────────────────────────────────────────
  const searchSuggestions = search.trim().length > 1
    ? products.filter(p => p.name.toLowerCase().includes(search.toLowerCase())).slice(0, 6)
    : [];

  // ── Auth helpers ─────────────────────────────────────────────────────────────
  async function doLogin() {
    setAuthError(""); setEmailFieldError(""); setPasswordFieldError("");
    if (!authEmail.trim() || !authPass) {
      setAuthError("Please enter your credentials");
      return;
    }
    setAuthLoading(true);
    try {
      const r = await fetch("/backend/api/users/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: authEmail, password: authPass }),
      });
      const d = await r.json();
      if (!r.ok) {
        const msg = (d.message || "").toLowerCase();
        if (msg.includes("not found") || msg.includes("no account") || msg.includes("exist") || msg.includes("email")) {
          setEmailFieldError("Email not found");
        } else if (msg.includes("password") || msg.includes("incorrect") || msg.includes("wrong") || msg.includes("invalid")) {
          setPasswordFieldError("Incorrect password");
        } else {
          setEmailFieldError("Email not found");
          setPasswordFieldError("Incorrect password");
        }
        return;
      }
      const u = { id: d.user.id, name: d.user.name, email: d.user.email, token: d.token, phone: d.user.phone };
      localStorage.removeItem("qf_addresses"); // don't carry over a previous account's saved addresses
      setUser(u); localStorage.setItem("qf_user", JSON.stringify(u));
      // Notify other already-mounted components in this same tab immediately — native
      // "storage" events only fire in OTHER tabs, so without this, a page that was already
      // open before this login (e.g. Products) would keep showing stale wishlist/user data
      // until manually refreshed.
      window.dispatchEvent(new StorageEvent("storage", { key: "qf_user", newValue: JSON.stringify(u) }));
      // Merge guest cart with user's saved backend cart
      const guestCart = cart; // current state before merging
      const merged = await fetchAndMergeCart(d.token, guestCart);
      setCart(merged);
      setShowLogin(false); setAuthEmail(""); setAuthPass(""); setAuthError("");
      router.push("/user");
    } catch { setAuthError("Network error. Please try again."); }
    finally { setAuthLoading(false); }
  }

  async function doRegister() {
    setAuthError("");
    if (!regName || !authEmail || !regPhone || !authPass) { setAuthError("All fields are required"); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail)) { setAuthError("Please enter a valid email address"); return; }
    const cleanPh = regPhone.replace(/\s+/g, "").replace(/^(\+91|91)/, "");
    if (!/^[6-9]\d{9}$/.test(cleanPh)) { setAuthError("Please enter a valid 10-digit Indian mobile number"); return; }
    if (authPass !== regPass2) { setAuthError("Passwords do not match"); return; }
    setAuthLoading(true);
    try {
      const r = await fetch("/backend/api/users/register", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: regName, email: authEmail, phone: regPhone, password: authPass }),
      });
      const d = await r.json();
      if (!r.ok) { setAuthError(d.message || "Registration failed"); return; }
      const u = { id: d.user.id, name: d.user.name, email: d.user.email, token: d.token, phone: d.user.phone };
      localStorage.removeItem("qf_addresses"); // don't carry over a previous account's saved addresses
      setUser(u); localStorage.setItem("qf_user", JSON.stringify(u));
      // Notify other already-mounted components in this same tab immediately — native
      // "storage" events only fire in OTHER tabs, so without this, a page that was already
      // open before this login (e.g. Products) would keep showing stale wishlist/user data
      // until manually refreshed.
      window.dispatchEvent(new StorageEvent("storage", { key: "qf_user", newValue: JSON.stringify(u) }));
      // New accounts start with whatever guest cart items they had
      const guestCart = cart;
      const merged = await fetchAndMergeCart(d.token, guestCart);
      setCart(merged);
      setShowLogin(false); setAuthError("");
      router.push("/user");
    } catch { setAuthError("Network error. Please try again."); }
    finally { setAuthLoading(false); }
  }

  async function logout() {
    const token = user?.token;
    if (token) await saveAndClearCart(token, cart);
    setCart({});
    setUser(null);
    // Clear the account's data out of the checkout/WhatsApp form state too — otherwise the
    // guest-details persist effect (which runs again the instant `user` goes null) would see
    // these still holding the previous account's values and save them over the real guest
    // details in localStorage before the guest auto-fill ever gets a chance to run.
    setCkName(""); setCkEmail(""); setCkPhone(""); setCkAddress(""); setCkCity("Pune");
    setWaName(""); setWaPhone(""); setWaAddress(""); setWaCity("Pune");
    localStorage.removeItem("qf_user");
    localStorage.removeItem("qf_wishlist");
    localStorage.removeItem("qf_addresses");
    // Notify other already-mounted components in this same tab immediately (see login above).
    window.dispatchEvent(new StorageEvent("storage", { key: "qf_user", newValue: null }));
    window.dispatchEvent(new StorageEvent("storage", { key: "qf_wishlist", newValue: null }));
    sessionStorage.clear();
    router.push("/");
  }
  function closeLogin() { setShowLogin(false); setAuthError(""); setEmailFieldError(""); setPasswordFieldError(""); setAuthEmail(""); setAuthPass(""); setForgotSent(false); }
  function resetAuth(tab: "login" | "register" | "forgot") {
    setAuthTab(tab); setAuthError(""); setEmailFieldError(""); setPasswordFieldError(""); setShowPass(false); setShowPass2(false);
    setAuthEmail(""); setAuthPass(""); setRegName(""); setRegPhone(""); setRegPass2(""); setForgotSent(false);
  }

  async function doForgotPassword() {
    setAuthError(""); setAuthLoading(true);
    try {
      const r = await fetch("/backend/api/users/forgot-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: authEmail }),
      });
      const d = await r.json();
      if (!r.ok) { setAuthError(d.message || "Failed to send reset email. Please try again."); return; }
      setForgotSent(true);
    } catch { setAuthError("Network error. Please try again."); }
    finally { setAuthLoading(false); }
  }

  // Inline validation helpers (computed from current values, non-empty fields only)
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail);
  const phoneCleanV = regPhone.replace(/\s+/g, "").replace(/^(\+91|91)/, "");
  const phoneValid = /^[6-9]\d{9}$/.test(phoneCleanV);

  // Guard dynamic values so SSR output matches initial client render (prevents hydration mismatch)
  const displayUser = mounted ? user : null;

  const navLinks = [
    { label: "Home", href: "/" },
    { label: "Products", href: "/products" },
    { label: "About Us", href: "/about-us" },
    { label: "Our Farms", href: "/our-farms" },
    { label: "Contact", href: "/contact" },
  ];

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "12px 14px", borderRadius: "9px",
    border: "1.5px solid #e5e7eb", fontSize: "14px",
    boxSizing: "border-box", outline: "none",
  };

  return (
    <>
      <style>{`
        /* phones/tablets: 16px fields so iOS doesn't zoom in on tap (desktop unchanged) */
        @media (pointer:coarse){.qf-touch16 input,.qf-touch16 select,.qf-touch16 textarea{font-size:16px!important}}
        .sn-cart-order-btn{flex:1;min-width:140px;padding:12px 8px;font-size:clamp(12px,2.8vw,16px);white-space:nowrap;border-radius:8px;text-align:center;}
        @media(max-width:400px){
          .sn-cart-order-btn{min-width:120px;padding:10px 6px;font-size:12px;}
        }
        .sn-nav{position:sticky;top:0;z-index:200;background:rgba(255,255,255,0.97);backdrop-filter:blur(12px);padding:0 2rem;display:flex;align-items:center;justify-content:space-between;height:76px;box-shadow:0 1px 0 #e9ede4,0 4px 20px rgba(0,0,0,.08);overflow:visible;}
        .sn-desk-nav{display:flex;gap:2.2rem;flex:1 1 auto;justify-content:center;align-items:center;}
        .sn-link{color:#4b5563;text-decoration:none;font-size:14px;font-weight:500;padding:5px 0;border-bottom:2px solid transparent;transition:all .22s;letter-spacing:0.01em;}
        .sn-link:hover,.sn-link.active{color:#2d8a4e;border-bottom-color:#2d8a4e;}
        .sn-hamburger{display:none;background:none;border:1.5px solid #e5e7eb;border-radius:9px;padding:7px 10px;cursor:pointer;font-size:17px;line-height:1;color:#374151;transition:all .2s;}
        .sn-search-wrap{position:relative;}
        .sn-desk-only{display:flex;}
        .sn-btn-g{background:#2d8a4e;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:700;transition:all .2s;}
        .sn-btn-g:hover{background:#1f6b3a;}
        .sn-suggestion-item{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-bottom:1px solid #f3f4f6;cursor:default;}
        .sn-suggestion-item:hover{background:#f9fafb;}
        .sn-suggestion-item:last-child{border-bottom:none;}
        .sn-mob-search{display:none;background:#fff;border-bottom:1px solid #e5e7eb;padding:8px 1rem;box-sizing:border-box;}

        /* Account dropdown — desktop & tablet (≥769px) */
        .sn-user-dropdown-wrap{position:relative;display:flex;align-items:center;}
        .sn-user-trigger{display:flex;align-items:center;gap:5px;padding:8px 12px;border-radius:8px;border:1.5px solid #e5e7eb;background:#fff;color:#374151;cursor:pointer;font-size:13px;font-weight:600;font-family:inherit;transition:all .2s;white-space:nowrap;}
        .sn-user-trigger:hover{border-color:#2d8a4e;color:#2d8a4e;}
        .sn-user-name{max-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
        .sn-drop-caret{font-size:9px;opacity:0.55;margin-left:1px;}
        /* Dropdown: visibility controlled by React state (dropOpen) — not CSS :hover */
        .sn-user-dropdown{position:absolute;top:100%;right:0;padding-top:6px;z-index:450;}
        .sn-user-dropdown-inner{background:#fff;border:1.5px solid #e9ede4;border-radius:14px;box-shadow:0 8px 32px rgba(0,0,0,.13);min-width:210px;padding:5px;overflow:hidden;}
        .sn-drop-item{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:9px;font-size:13.5px;font-weight:500;color:#374151;text-decoration:none;cursor:pointer;transition:background .15s;border:none;background:none;width:100%;text-align:left;font-family:inherit;}
        .sn-drop-item:hover{background:#f0fdf4;color:#166534;}
        .sn-drop-divider{height:1px;background:#f1f5f9;margin:4px 0;}
        .sn-drop-signout{color:#dc2626!important;}
        .sn-drop-signout:hover{background:#fef2f2!important;color:#b91c1c!important;}

        @media(max-width:1024px){
          .sn-desk-nav{display:none!important;}
          .sn-search-wrap{display:none!important;}
          .sn-hamburger{display:flex!important;}
          .sn-mob-search{display:flex!important;}
          .sn-signin-text{display:none!important;}
          .sn-cart-text{display:none!important;}
          .sn-signin-btn{padding:8px 9px!important;}
          .sn-cart-btn{padding:8px 10px!important;}
        }
        @media(max-width:768px){
          .sn-user-dropdown-wrap{display:none!important;}
        }
        nextjs-portal{display:none!important}
      `}</style>

      {/* ── Ordering paused (admin Settings) — slim banner above the navbar ── */}
      {mounted && !cartEnabled && (
        <div data-ordering-paused-banner role="status" style={PAUSED_BANNER_STYLE}>{ORDERING_PAUSED_BANNER}</div>
      )}

      {/* ── Navbar ── */}
      <nav ref={navRef} className="sn-nav">
        <Link href="/" style={{ lineHeight: 0, flexShrink: 0 }} onClick={() => { if (pathname === "/") window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <img src="/logo.webp" alt="QualiFresh" style={{ height: "60px", width: "auto", display: "block", objectFit: "contain" }} />
        </Link>

        {/* Desktop nav links */}
        <div className="sn-desk-nav">
          {navLinks.map(item => (
            <Link key={item.label} href={item.href}
              className={`sn-link${(`/${activePage}` === item.href || (item.href === "/" && pathname === "/")) ? " active" : ""}`}>
              {item.label}
            </Link>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
          {/* Desktop search */}
          <div ref={searchRef} className="sn-search-wrap">
            <input
              value={search}
              onChange={e => { setSearch(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              placeholder="Search products…"
              style={{ padding: "9px 30px 9px 34px", borderRadius: "24px", border: "1.5px solid #e5e7eb", fontSize: "13px", width: "180px", background: "#f7faf8", transition: "all .25s", outline: "none", fontFamily: "inherit" }}
              onFocusCapture={e => { e.target.style.width = "220px"; e.target.style.background = "#fff"; e.target.style.borderColor = "#2d8a4e"; e.target.style.boxShadow = "0 0 0 3px rgba(45,138,78,0.1)"; }}
              onBlur={e => { e.target.style.width = "180px"; e.target.style.background = "#f7faf8"; e.target.style.borderColor = "#e5e7eb"; e.target.style.boxShadow = "none"; }}
            />
            <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", fontSize: "13px", pointerEvents: "none", color: "#9ca3af" }}>🔍</span>
            {search && (
              <button onClick={() => { setSearch(""); setSearchOpen(false); }} style={{ position: "absolute", right: "9px", top: "50%", transform: "translateY(-50%)", background: "#d1d5db", border: "none", borderRadius: "50%", width: "18px", height: "18px", cursor: "pointer", fontSize: "11px", color: "#374151", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, fontWeight: 600 }}>✕</button>
            )}
            {searchOpen && searchSuggestions.length > 0 && (
              <div style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, background: "#fff", border: "1.5px solid #e5e7eb", borderRadius: "12px", boxShadow: "0 8px 24px rgba(0,0,0,0.12)", zIndex: 300, overflow: "hidden", minWidth: "260px" }}>
                {searchSuggestions.map(p => (
                  <div key={p._id} className="sn-suggestion-item">
                    <span style={{ fontSize: "12.5px", color: "#111827", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                    <span style={{ fontSize: "12px", color: "#6b7280", flexShrink: 0, margin: "0 8px" }}>₹{p.price}</span>
                    {!cartEnabled ? (
                      <span data-ordering-paused style={{ padding: "3px 10px", borderRadius: "6px", background: "#f3f4f6", color: "#9ca3af", fontWeight: 700, fontSize: "11px", flexShrink: 0, fontFamily: "inherit" }}>
                        Paused
                      </span>
                    ) : p.stock === 0 ? (
                      <span style={{ padding: "3px 10px", borderRadius: "6px", background: "#f3f4f6", color: "#9ca3af", fontWeight: 700, fontSize: "11px", flexShrink: 0, fontFamily: "inherit" }}>
                        Out of Stock
                      </span>
                    ) : (
                      <button
                        onMouseDown={e => { e.preventDefault(); addToCart(p._id); setSearch(""); setSearchOpen(false); }}
                        style={{ padding: "3px 10px", borderRadius: "6px", border: "none", background: "#2d8a4e", color: "#fff", fontWeight: 700, fontSize: "11px", cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>
                        + Add
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sign In / User */}
          {displayUser ? (
            <>
              {/* Desktop & Tablet (≥769px): state-controlled click dropdown */}
              <div className="sn-user-dropdown-wrap" ref={dropRef}>
                <button className="sn-user-trigger" onClick={() => setDropOpen(v => !v)}>
                  <UserSvg />
                  <span className="sn-user-name">Hi, {displayUser.name.split(" ")[0]}</span>
                  <span className="sn-drop-caret" style={{ transform: dropOpen ? "rotate(180deg)" : "none", transition: "transform .2s" }}>▼</span>
                </button>
                <div className="sn-user-dropdown" style={{ display: dropOpen ? "block" : "none" }}>
                  <div className="sn-user-dropdown-inner">
                    <Link href="/user/profile" className="sn-drop-item" onClick={() => setDropOpen(false)}><span>👤</span> My Profile</Link>
                    <Link href="/user/orders" className="sn-drop-item" onClick={() => setDropOpen(false)}><span>📦</span> My Orders</Link>
                    <Link href="/user/addresses" className="sn-drop-item" onClick={() => setDropOpen(false)}><span>📍</span> Addresses</Link>
                    <Link href="/user/wishlist" className="sn-drop-item" onClick={() => setDropOpen(false)}><span>❤️</span> Wishlist</Link>
                    <div className="sn-drop-divider" />
                    <button className="sn-drop-item sn-drop-signout" onClick={() => { setDropOpen(false); logout(); }}>
                      <span>🚪</span> Sign Out
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <button onClick={() => { setShowLogin(true); resetAuth("login"); }}
              className="sn-signin-btn"
              style={{ display: "flex", alignItems: "center", gap: "5px", padding: "8px 14px", borderRadius: "8px", border: "1.5px solid #e5e7eb", background: "#fff", color: "#374151", cursor: "pointer", fontSize: "13px", fontWeight: 600, transition: "all .2s" }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#2d8a4e"; (e.currentTarget as HTMLButtonElement).style.color = "#2d8a4e"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#e5e7eb"; (e.currentTarget as HTMLButtonElement).style.color = "#374151"; }}>
              <UserSvg /><span className="sn-signin-text">Sign In</span>
            </button>
          )}

          {/* Cart button */}
          {cartEnabled && (
            <button onClick={() => setShowCart(true)} className="sn-btn-g sn-cart-btn"
              style={{ padding: "9px 16px", fontSize: "13.5px", display: "flex", alignItems: "center", gap: "6px" }}>
              <CartSvg />
              {cartCount > 0 && (
                <span style={{ background: "#fff", color: "#2d8a4e", borderRadius: "50%", width: "19px", height: "19px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: 800 }}>{cartCount}</span>
              )}
              <span className="sn-cart-text">Cart</span>
            </button>
          )}

          {/* Hamburger */}
          <button onClick={() => setShowAccountMenu(true)} className="sn-hamburger">
            ☰
          </button>
        </div>
      </nav>

      {/* ── Cart Drawer (3-step: cart → checkout form → confirmed) ── */}
      {showCart && (
        <>
          <div onClick={() => { if (!ckLoading) closeCart(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 490, backdropFilter: "blur(3px)" }} />
          <div style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: "clamp(300px,92vw,390px)", background: "#fff", boxShadow: "-6px 0 40px rgba(0,0,0,.18)", zIndex: 500, display: "flex", flexDirection: "column" }}>

            {/* Header */}
            <div style={{ padding: "1rem 1.3rem", borderBottom: "1px solid #e5e7eb", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f0fdf4" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {(cartStep === 2 || cartStep === 3) && (
                  <button onClick={() => setCartStep(cartStep === 3 ? 2 : 1)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "#6b7280", padding: "0 4px 0 0", lineHeight: 1 }}>←</button>
                )}
                <img src="/logo.webp" alt="QualiFresh" style={{ height: "30px", objectFit: "contain" }} />
                <span style={{ fontWeight: 700, color: "#166534", fontSize: "14.5px" }}>
                  {cartStep === 4 ? "Order Confirmed 🎉" : cartStep === 3 ? "Payment" : cartStep === 2 ? "Checkout" : `Cart (${cartCount})`}
                </span>
              </div>
              <button onClick={() => { if (!ckLoading) closeCart(); }} style={{ background: "none", border: "none", fontSize: "20px", cursor: "pointer", color: "#6b7280" }}>✕</button>
            </div>

            {/* ── STEP 1: Cart Items ── */}
            {cartStep === 1 && (
              <>
                <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.3rem" }}>
                  {cartItems.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "3.5rem 1rem", color: "#9ca3af" }}>
                      <div style={{ fontSize: "52px", marginBottom: "1rem" }}>🛒</div>
                      <p style={{ fontWeight: 700, fontSize: "15px", color: "#374151", margin: "0 0 4px" }}>Your cart is empty</p>
                      <p style={{ fontSize: "13px", marginBottom: "1.5rem" }}>Add fresh exotic veggies to get started!</p>
                      <a href="/products" onClick={closeCart}
                        style={{ padding: "11px 28px", fontSize: "14px", borderRadius: "10px", background: "#2d8a4e", color: "#fff", fontWeight: 700, textDecoration: "none", display: "inline-block" }}>
                        Shop Now →
                      </a>
                    </div>
                  ) : cartItems.map(p => (
                    <div key={p._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 0", borderBottom: "1px solid #f3f4f6", gap: "8px", flexWrap: "wrap" }}>
                      <div style={{ display: "flex", gap: "10px", alignItems: "center", flex: 1, minWidth: 0 }}>
                        {p.imageUrl && p.imageUrl.startsWith("http") ? (
                          <img src={cldImg(p.imageUrl, 100)} alt={p.name} loading="lazy" style={{ width: "46px", height: "46px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />
                        ) : (
                          <div style={{ width: "46px", height: "46px", borderRadius: "8px", background: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px", flexShrink: 0 }}>🥬</div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <p style={{ margin: "0 0 1px", fontWeight: 700, fontSize: "12.5px", color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</p>
                          {p.quantityLabel && <p style={{ margin: 0, fontSize: "11px", color: "#9ca3af" }}>{p.quantityLabel}</p>}
                          <p style={{ margin: "2px 0 0", fontWeight: 800, color: "#2d8a4e", fontSize: "13.5px" }}>₹{p.price * cart[p._id]}</p>
                          {p.stock === 0 && (
                            <p style={{ margin: "3px 0 0", fontWeight: 700, color: "#dc2626", fontSize: "11px" }}>Out of Stock – Remove to Proceed</p>
                          )}
                        </div>
                      </div>
                      {p.stock === 0 ? (
                        <button onClick={() => removeItemFromCart(p._id)}
                          style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: "6px", padding: "6px 12px", cursor: "pointer", fontWeight: 700, fontSize: "12px", flexShrink: 0 }}>
                          Remove
                        </button>
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: "4px", flexShrink: 0 }}>
                          <button onClick={() => removeFromCart(p._id)} style={{ background: "#f3f4f6", border: "none", borderRadius: "6px", width: "26px", height: "26px", cursor: "pointer", fontWeight: 800, fontSize: "14px" }}>−</button>
                          <span style={{ fontWeight: 800, minWidth: "18px", textAlign: "center", fontSize: "13px" }}>{cart[p._id]}</span>
                          <button onClick={() => addToCart(p._id)} style={{ background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "6px", width: "26px", height: "26px", cursor: "pointer", fontWeight: 800, fontSize: "14px" }}>+</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {cartItems.length > 0 && (
                  <div style={{ padding: "1rem 1.3rem", borderTop: "2px solid #f0fdf4" }}>
                    {[["Subtotal", `₹${cartTotal}`], ["Delivery", deliveryCost === 0 ? "FREE 🎉" : `₹${deliveryCost}`]].map(([l, v]) => (
                      <div key={l} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#6b7280", marginBottom: "5px" }}>
                        <span>{l}</span>
                        <span style={{ color: l === "Delivery" && deliveryCost === 0 ? "#16a34a" : undefined, fontWeight: l === "Delivery" && deliveryCost === 0 ? 700 : 400 }}>{v}</span>
                      </div>
                    ))}
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "16px", marginBottom: "12px", borderTop: "1px solid #e5e7eb", paddingTop: "9px" }}>
                      <span>Total</span><span style={{ color: "#1a3c2e" }}>₹{grandTotal}</span>
                    </div>
                    {cartTotal > 0 && cartTotal < storeInfo.freeDeliveryFrom && (
                      <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "7px", padding: "7px 10px", fontSize: "11.5px", color: "#166534", marginBottom: "10px" }}>
                        🚚 Add ₹{storeInfo.freeDeliveryFrom - cartTotal} more for <strong>free delivery!</strong>
                      </div>
                    )}
                    {hasOutOfStockItem && (
                      <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "7px", padding: "7px 10px", fontSize: "11.5px", color: "#dc2626", marginBottom: "10px", fontWeight: 600 }}>
                        ⚠️ Out of Stock – Remove to Proceed
                      </div>
                    )}
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button onClick={openCheckout} disabled={hasOutOfStockItem} className="sn-cart-order-btn"
                        style={{ background: hasOutOfStockItem ? "#e5e7eb" : "#28a745", color: hasOutOfStockItem ? "#9ca3af" : "#fff", border: "none", cursor: hasOutOfStockItem ? "not-allowed" : "pointer", fontWeight: 700, fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
                        {hasOutOfStockItem ? (
                          "Remove Out of Stock Items"
                        ) : (
                          <>
                            {/* Email Icon */}
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="18"
                              height="18"
                              fill="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2
        2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0
        4-8 5-8-5V6l8 5 8-5v2z" />
                            </svg>

                            Email Order →
                          </>
                        )}
                      </button>
                      <button type="button" disabled={hasOutOfStockItem || waLoading} onClick={placeWhatsAppOrder} className="sn-cart-order-btn"
                        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", background: hasOutOfStockItem ? "#e5e7eb" : "#25D366", color: hasOutOfStockItem ? "#9ca3af" : "#fff", border: "none", fontWeight: 700, fontFamily: "inherit", cursor: hasOutOfStockItem ? "not-allowed" : "pointer" }}>
                        <WhatsAppIcon size={16} /> WhatsApp Order
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ── STEP 2: Checkout Form ── */}
            {cartStep === 2 && (
              <div className="qf-touch16" style={{ flex: 1, overflowY: "auto", padding: "1rem 1.3rem" }}>
                {/* Order summary (collapsed) */}
                <div style={{ background: "#f9fafb", borderRadius: "10px", padding: "10px 14px", marginBottom: "1.2rem" }}>
                  <p style={{ margin: "0 0 6px", fontSize: "11px", fontWeight: 700, color: "#374151", textTransform: "uppercase", letterSpacing: "0.5px" }}>Order Summary ({cartItems.length} items)</p>
                  {cartItems.map(p => (
                    <div key={p._id} style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", color: "#374151", marginBottom: "3px" }}>
                      <span>{p.name} × {cart[p._id]}</span><span style={{ fontWeight: 700 }}>₹{p.price * cart[p._id]}</span>
                    </div>
                  ))}
                  <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: "7px", marginTop: "6px", display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "13.5px" }}>
                    <span>Total</span><span style={{ color: "#1a3c2e" }}>₹{grandTotal}</span>
                  </div>
                </div>

                {/* Form */}
                {(() => {
                  const fStyle: React.CSSProperties = { width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13.5px", boxSizing: "border-box", outline: "none" };
                  const lStyle: React.CSSProperties = { display: "block", fontSize: "11.5px", fontWeight: 700, color: "#374151", marginBottom: "4px" };
                  return (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      <div>
                        <label style={lStyle}>Full Name <span style={{ color: "#ef4444" }}>*</span></label>
                        <input type="text" placeholder="Your name" value={ckName} onChange={e => setCkName(e.target.value)} style={fStyle}
                          onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
                      </div>
                      <div>
                        <label style={lStyle}>Mobile Number <span style={{ color: "#ef4444" }}>*</span></label>
                        <input type="tel" placeholder="e.g. 9876543210" value={ckPhone} onChange={e => setCkPhone(e.target.value)}
                          style={{ ...fStyle, borderColor: ckPhone && !ckPhoneValid ? "#ef4444" : "#e5e7eb" }}
                          onFocus={e => (e.target.style.borderColor = ckPhone && !ckPhoneValid ? "#ef4444" : "#2d8a4e")}
                          onBlur={e => (e.target.style.borderColor = ckPhone && !ckPhoneValid ? "#ef4444" : "#e5e7eb")} />
                        {ckPhone && !ckPhoneValid && <p style={{ color: "#ef4444", fontSize: "11px", margin: "3px 0 0" }}>Enter a valid 10-digit Indian mobile number</p>}
                      </div>
                      <div>
                        <label style={lStyle}>Email (for confirmation)</label>
                        <input type="email" placeholder="your@email.com" value={ckEmail} onChange={e => setCkEmail(e.target.value)} style={fStyle}
                          onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
                      </div>
                      <div>
                        <label style={lStyle}>Delivery Address <span style={{ color: "#ef4444" }}>*</span></label>
                        <input type="text" placeholder="Flat, Street, Area" value={ckAddress} onChange={e => setCkAddress(e.target.value)} style={fStyle}
                          onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
                      </div>
                      <div>
                        <label style={lStyle}>City</label>
                        <input type="text" placeholder="Pune / Mumbai" value={ckCity} onChange={e => setCkCity(e.target.value)} style={fStyle}
                          onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
                      </div>
                      <div>
                        <label style={lStyle}>Delivery Slot <span style={{ color: "#ef4444" }}>*</span></label>
                        <select value={ckSlot} onChange={e => setCkSlot(e.target.value)} onFocus={ckDelivery.refreshDates} translate="no" className="notranslate" style={{ ...fStyle, cursor: "pointer", background: "#fff" }}>
                          {ckDelivery.slots.map(s => <option key={slotValue(s)} value={slotValue(s)} translate="no" className="notranslate">{slotOptionText(s)}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={lStyle}>Special Instructions (optional)</label>
                        <textarea placeholder="e.g. Leave at door, call on arrival…" value={ckNotes} onChange={e => setCkNotes(e.target.value)} rows={2}
                          style={{ ...fStyle, resize: "none" }}
                          onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
                      </div>
                      {ckError && <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "9px 12px", fontSize: "12.5px", color: "#dc2626" }}>{ckError}</div>}
                      <button onClick={() => { if (ckCanSubmit) setCartStep(3); }} disabled={!ckCanSubmit}
                        style={{ width: "100%", padding: "13px", fontSize: "14.5px", background: ckCanSubmit ? "#2d8a4e" : "#e5e7eb", color: ckCanSubmit ? "#fff" : "#9ca3af", border: "none", borderRadius: "9px", cursor: ckCanSubmit ? "pointer" : "not-allowed", fontWeight: 700, fontFamily: "inherit" }}>
                        Proceed to Payment · ₹{grandTotal} →
                      </button>
                      <p style={{ textAlign: "center", fontSize: "11px", color: "#9ca3af", margin: "0" }}>Pay on delivery · No advance required</p>
                      <div style={{ textAlign: "center", paddingTop: "8px", borderTop: "1px solid #f3f4f6" }}>
                        <button type="button" disabled={waLoading} onClick={placeWhatsAppOrder}
                          style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#25d366", color: "#fff", padding: "10px 18px", border: "none", borderRadius: "8px", fontWeight: 700, fontSize: "13px", fontFamily: "inherit", cursor: waLoading ? "not-allowed" : "pointer" }}>
                          <WhatsAppIcon size={15} /> Order via WhatsApp instead
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* ── STEP 3: Payment (scaffold) ── */}
            {cartStep === 3 && (
              <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.3rem" }}>
                {/* Demo notice */}
                <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "9px", padding: "9px 12px", marginBottom: "1.2rem", fontSize: "11.5px", color: "#92400e" }}>
                  🚧 <strong>Payment coming soon</strong> — for now your order is placed as Pay on Delivery.
                </div>
                {/* Order total */}
                <div style={{ background: "#f9fafb", borderRadius: "10px", padding: "10px 14px", marginBottom: "1.2rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "14px" }}>
                    <span style={{ color: "#374151" }}>Amount to Pay</span>
                    <span style={{ color: "#1a3c2e" }}>₹{grandTotal}</span>
                  </div>
                  <div style={{ fontSize: "11px", color: "#9ca3af", marginTop: "3px" }}>Delivery: {deliveryCost === 0 ? "FREE" : `₹${deliveryCost}`}</div>
                </div>
                {/* Payment method selector */}
                <p style={{ fontSize: "11.5px", fontWeight: 700, color: "#374151", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Select Payment Method</p>
                {([
                  { id: "cod", label: "Cash on Delivery", sub: "Pay when your order arrives", icon: "💵" },
                  { id: "upi", label: "UPI / GPay", sub: "Coming soon — not yet active", icon: "📱" },
                  { id: "card", label: "Card Payment", sub: "Coming soon — not yet active", icon: "💳" },
                ] as { id: "cod" | "upi" | "card"; label: string; sub: string; icon: string }[]).map(m => (
                  <div key={m.id} onClick={() => setPayMethod(m.id)}
                    style={{ display: "flex", alignItems: "center", gap: "12px", padding: "11px 14px", borderRadius: "10px", border: `2px solid ${payMethod === m.id ? "#2d8a4e" : "#e5e7eb"}`, background: payMethod === m.id ? "#f0fdf4" : "#fff", marginBottom: "8px", cursor: m.id === "cod" ? "pointer" : "default", opacity: m.id !== "cod" ? 0.55 : 1, transition: "all .18s" }}>
                    <span style={{ fontSize: "22px", lineHeight: 1 }}>{m.icon}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#111827" }}>{m.label}</div>
                      <div style={{ fontSize: "11px", color: "#6b7280" }}>{m.sub}</div>
                    </div>
                    <div style={{ width: "18px", height: "18px", borderRadius: "50%", border: `2px solid ${payMethod === m.id ? "#2d8a4e" : "#d1d5db"}`, background: payMethod === m.id ? "#2d8a4e" : "#fff", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {payMethod === m.id && <div style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#fff" }} />}
                    </div>
                  </div>
                ))}
                {ckError && <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "9px 12px", fontSize: "12.5px", color: "#dc2626", marginBottom: "10px" }}>{ckError}</div>}
                <button onClick={placeOrder} disabled={ckLoading || payMethod !== "cod"}
                  style={{ width: "100%", padding: "13px", fontSize: "14.5px", background: !ckLoading ? "#2d8a4e" : "#e5e7eb", color: !ckLoading ? "#fff" : "#9ca3af", border: "none", borderRadius: "9px", cursor: !ckLoading ? "pointer" : "not-allowed", fontWeight: 700, fontFamily: "inherit", marginTop: "4px" }}>
                  {ckLoading ? "Placing Order…" : `Confirm & Place Order · ₹${grandTotal}`}
                </button>
                <p style={{ textAlign: "center", fontSize: "11px", color: "#9ca3af", margin: "6px 0 0" }}>Secured · No advance required</p>
              </div>
            )}

            {/* ── STEP 4: Order Confirmed ── */}
            {cartStep === 4 && (
              <div style={{ flex: 1, overflowY: "auto", padding: "2rem 1.3rem", textAlign: "center" }}>
                <div style={{ width: "68px", height: "68px", background: "linear-gradient(135deg,#2d8a4e,#16a34a)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "30px", margin: "0 auto 14px" }}>🌿</div>
                <h3 style={{ margin: "0 0 6px", fontSize: "1.2rem", fontWeight: 800, color: "#166534" }}>Order Placed!</h3>
                <div style={{ display: "inline-block", background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "10px", padding: "8px 22px", margin: "8px 0 14px", fontWeight: 800, fontSize: "17px", color: "#1a3c2e" }}>{ckOrderNum}</div>
                <p style={{ fontSize: "13.5px", color: "#6b7280", marginBottom: "6px" }}>Thank you, <strong>{ckName}</strong>! Your order is confirmed.</p>
                {ckEmail && <p style={{ fontSize: "12.5px", color: "#6b7280", marginBottom: "14px" }}>Confirmation sent to <strong>{ckEmail}</strong>.</p>}
                <div style={{ background: "#f9fafb", borderRadius: "10px", padding: "12px 16px", margin: "14px 0", textAlign: "left", fontSize: "12.5px", color: "#374151" }}>
                  <div>📅 Delivery: <strong>{slotValueText(ckSlot, ckDelivery.slots)}</strong></div>
                  <div style={{ marginTop: "4px" }}>📍 {ckAddress}{ckCity ? `, ${ckCity}` : ""}</div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <button onClick={() => { closeCart(); setCkName(""); setCkEmail(""); setCkPhone(""); setCkAddress(""); setCkNotes(""); setCkOrderNum(""); }}
                    style={{ padding: "12px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "9px", fontWeight: 700, fontSize: "14px", cursor: "pointer", fontFamily: "inherit" }}>
                    Continue Shopping
                  </button>
                  <a href={`https://wa.me/${siteConfig.whatsapp}?text=${encodeURIComponent(`Hi QualiFresh! Order ${ckOrderNum} confirmed.\nName: ${ckName} | Phone: ${ckPhone}\nDelivery: ${slotValueText(ckSlot, ckDelivery.slots, true)}\nAddress: ${ckAddress}${ckCity ? ", " + ckCity : ""}`)}`}
                    target="_blank" rel="noreferrer"
                    style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "7px", background: "#25d366", color: "#fff", padding: "11px", borderRadius: "9px", textDecoration: "none", fontWeight: 700, fontSize: "13.5px" }}>
                    <WhatsAppIcon size={16} /> Share on WhatsApp
                  </a>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Customer reviews: small "How was your order?" sheet (never over the cart / popups; not on /checkout) ── */}
      <ReviewPrompt suppressed={showCart || waPopupOpen || showContactModal} raised={cartEnabled && cartCount > 0 && !showCart} />

      {/* ── Floating mail button (visible on all SiteNav pages) ── */}
      <button onClick={() => setShowContactModal(true)} title={`Email Support: ${siteConfig.email}`}
        className={`qf-fab qf-fab-mail${cartEnabled && cartCount > 0 && !showCart ? " cart-active" : ""}`}
        style={{ cursor: "pointer" }}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
          <polyline points="22,6 12,13 2,6" />
        </svg>
      </button>

      {/* ── Contact Support Modal (SMTP) ── */}
      {showContactModal && (
        <>
          <div onClick={closeContactModal} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 500, backdropFilter: "blur(3px)" }} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", background: "#fff", borderRadius: "18px", padding: "2rem", width: "clamp(300px,90vw,420px)", maxHeight: "92vh", overflowY: "auto", zIndex: 600, boxShadow: "0 24px 60px rgba(0,0,0,0.2)" }}>
            {contactSent ? (
              <div style={{ textAlign: "center", padding: "1.5rem 0" }}>
                <div style={{ fontSize: "52px", marginBottom: "14px" }}>✅</div>
                <h2 style={{ fontSize: "1.2rem", fontWeight: 800, color: "#166534", margin: "0 0 8px" }}>Message Sent!</h2>
                <p style={{ fontSize: "13.5px", color: "#6b7280", marginBottom: "20px" }}>We received your message and will reply within a few hours.</p>
                <button onClick={closeContactModal} className="sn-btn-g" style={{ padding: "11px 28px", fontSize: "14px", borderRadius: "8px" }}>Close</button>
              </div>
            ) : (
              <>
                <div style={{ textAlign: "center", marginBottom: "1.3rem", position: "relative" }}>
                  <button onClick={closeContactModal} style={{ position: "absolute", right: 0, top: 0, background: "none", border: "none", fontSize: "20px", cursor: "pointer", color: "#6b7280" }}>✕</button>
                  <img src="/logo.webp" alt="QualiFresh" style={{ height: "56px", width: "auto", display: "block", margin: "0 auto 8px", objectFit: "contain" }} />
                  <h2 style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0f1a0f", margin: "0 0 4px" }}>Contact Support</h2>
                  <a href={`tel:${siteConfig.phone}`} style={{ fontSize: "12.5px", color: "#2d8a4e", textDecoration: "none" }}>📞 {siteConfig.phoneDisplay}</a>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {([
                    { label: "Your Name", placeholder: "e.g. Priya Sharma", value: contactName, set: setContactName, type: "text" },
                    { label: "Your Email", placeholder: "your@email.com", value: contactEmail, set: setContactEmail, type: "email", required: true },
                    { label: "Mobile Number", placeholder: "e.g. 9876543210", value: contactMobile, set: setContactMobile, type: "tel" },
                  ] as { label: string; placeholder: string; value: string; set: (v: string) => void; type: string; required?: boolean }[]).map(f => (
                    <div key={f.label}>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "4px" }}>
                        {f.label}{f.required && <span style={{ color: "#ef4444" }}> *</span>}
                      </label>
                      <input type={f.type} placeholder={f.placeholder} value={f.value} onChange={e => f.set(e.target.value)}
                        style={inputStyle}
                        onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
                    </div>
                  ))}
                  <div>
                    <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "4px" }}>Message <span style={{ color: "#ef4444" }}>*</span></label>
                    <textarea placeholder="How can we help you?" value={contactMsg} onChange={e => setContactMsg(e.target.value)} rows={4}
                      style={{ ...inputStyle, resize: "vertical" }}
                      onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
                  </div>
                  {(() => {
                    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail);
                    const phoneOk = !contactMobile || /^[6-9]\d{9}$/.test(contactMobile.replace(/\s+/g, "").replace(/^(\+91|91)/, ""));
                    const canSend = contactEmail.trim() && emailOk && contactMsg.trim() && phoneOk;
                    return (
                      <>
                        {contactEmail && !emailOk && <p style={{ color: "#ef4444", fontSize: "12px", margin: "2px 0 0" }}>Please enter a valid email</p>}
                        {contactMobile && !phoneOk && <p style={{ color: "#ef4444", fontSize: "12px", margin: "2px 0 0" }}>Please enter a valid 10-digit mobile number</p>}
                        {contactError && <p style={{ color: "#ef4444", fontSize: "12px", margin: "2px 0 0" }}>{contactError}</p>}
                        <button disabled={!canSend || contactSending}
                          onClick={async () => {
                            if (!canSend || contactSending) return;
                            setContactSending(true); setContactError("");
                            try {
                              const r = await fetch("/backend/api/contact", {
                                method: "POST", headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ name: contactName.trim() || "Not provided", email: contactEmail.trim(), phone: contactMobile.trim(), message: contactMsg.trim() }),
                              });
                              if (!r.ok) { const d = await r.json(); setContactError(d.message || "Failed to send. Please try again."); return; }
                              setContactSent(true);
                            } catch { setContactError("Network error. Please try again."); }
                            finally { setContactSending(false); }
                          }}
                          style={{ width: "100%", marginTop: "10px", padding: "12px", fontSize: "14px", background: (!canSend || contactSending) ? "#e5e7eb" : "#2d8a4e", color: (!canSend || contactSending) ? "#9ca3af" : "#fff", border: "none", borderRadius: "9px", cursor: (!canSend || contactSending) ? "not-allowed" : "pointer", fontWeight: 700, fontFamily: "inherit" }}>
                          {contactSending ? "Sending…" : "Send Message"}
                        </button>
                      </>
                    );
                  })()}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* ── WhatsApp Order popup — collects name/phone/address, then logs the order and redirects ── */}
      {waPopupOpen && (
        <>
          <div onClick={() => !waLoading && setWaPopupOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 500, backdropFilter: "blur(3px)" }} />
          <div className="qf-touch16" style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", background: "#fff", borderRadius: "18px", padding: "2rem", width: "clamp(300px,90vw,420px)", maxHeight: "92vh", overflowY: "auto", zIndex: 600, boxShadow: "0 24px 60px rgba(0,0,0,0.2)" }}>
            <div style={{ textAlign: "center", marginBottom: "1.3rem", position: "relative" }}>
              <button onClick={() => !waLoading && setWaPopupOpen(false)} style={{ position: "absolute", right: 0, top: 0, background: "none", border: "none", fontSize: "20px", cursor: "pointer", color: "#6b7280" }}>✕</button>
              <div style={{ width: "48px", height: "48px", borderRadius: "50%", background: "#25d366", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 10px" }}>
                <WhatsAppIcon size={24} />
              </div>
              <h2 style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0f1a0f", margin: "0 0 4px" }}>WhatsApp Order</h2>
              <p style={{ fontSize: "12.5px", color: "#6b7280", margin: 0 }}>Just need a few details to send your order</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "4px" }}>Full Name <span style={{ color: "#ef4444" }}>*</span></label>
                <input type="text" placeholder="Your name" value={waName} onChange={e => setWaName(e.target.value)}
                  style={inputStyle}
                  onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "4px" }}>Mobile Number <span style={{ color: "#ef4444" }}>*</span></label>
                <input type="tel" placeholder="e.g. 9876543210" value={waPhone} onChange={e => setWaPhone(e.target.value)}
                  style={{ ...inputStyle, borderColor: waPhone && !waPhoneValid ? "#ef4444" : "#e5e7eb" }}
                  onFocus={e => (e.target.style.borderColor = waPhone && !waPhoneValid ? "#ef4444" : "#2d8a4e")} onBlur={e => (e.target.style.borderColor = waPhone && !waPhoneValid ? "#ef4444" : "#e5e7eb")} />
                {waPhone && !waPhoneValid && <p style={{ color: "#ef4444", fontSize: "11px", margin: "3px 0 0" }}>Enter a valid 10-digit Indian mobile number</p>}
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "4px" }}>Delivery Address <span style={{ color: "#9ca3af", fontWeight: 400 }}>(optional)</span></label>
                <input type="text" placeholder="Flat, Street, Area" value={waAddress} onChange={e => setWaAddress(e.target.value)}
                  style={inputStyle}
                  onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "4px" }}>City <span style={{ color: "#ef4444" }}>*</span></label>
                <input type="text" placeholder="Pune / Mumbai" value={waCity} onChange={e => setWaCity(e.target.value)}
                  style={inputStyle}
                  onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "4px" }}>Delivery Slot <span style={{ color: "#ef4444" }}>*</span></label>
                <select value={waSlot} onChange={e => setWaSlot(e.target.value)} onFocus={waDelivery.refreshDates} translate="no" className="notranslate" style={{ ...inputStyle, cursor: "pointer", background: "#fff" }}>
                  <option value="">Select delivery slot</option>
                  {waDelivery.slots.map(s => <option key={slotValue(s)} value={slotValue(s)} translate="no" className="notranslate">{slotOptionText(s)}</option>)}
                </select>
                {!waSlot && <p style={{ color: "#ef4444", fontSize: "11px", margin: "3px 0 0" }}>Please select delivery slot.</p>}
              </div>
              {waError && <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "9px 12px", fontSize: "12.5px", color: "#dc2626" }}>{waError}</div>}
              <button disabled={!waCanSubmit || waLoading} onClick={submitWaPopup}
                style={{ width: "100%", marginTop: "6px", padding: "12px", fontSize: "14px", background: (!waCanSubmit || waLoading) ? "#e5e7eb" : "#25d366", color: (!waCanSubmit || waLoading) ? "#9ca3af" : "#fff", border: "none", borderRadius: "9px", cursor: (!waCanSubmit || waLoading) ? "not-allowed" : "pointer", fontWeight: 700, fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
                {waLoading ? "Placing Order…" : <><WhatsAppIcon size={16} /> Continue to WhatsApp</>}
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Floating cart button (visible on all SiteNav pages) ── */}
      {cartEnabled && cartCount > 0 && !showCart && (
        <button onClick={() => setShowCart(true)} className="qf-fab qf-fab-cart" style={{ display: "flex" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" /></svg>
          {cartCount} · <strong>₹{cartTotal}</strong>
        </button>
      )}

      {/* ── Mobile search bar: fixed below navbar, hidden when slide-in is open ── */}
      {!showAccountMenu && (
        <div className="sn-mob-search">
          <div style={{ position: "relative", flex: 1 }}>
            <input
              value={search}
              onChange={e => { setSearch(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={e => { if (e.key === "Enter" && search.trim()) { window.location.href = `/products?q=${encodeURIComponent(search.trim())}`; } }}
              placeholder="Search vegetables, herbs…"
              style={{ width: "100%", padding: "9px 12px 9px 32px", borderRadius: "10px", border: "1.5px solid #e5e7eb", fontSize: "14px", fontFamily: "inherit", boxSizing: "border-box" as const, outline: "none" }} />
            <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", fontSize: "14px", pointerEvents: "none" }}>🔍</span>
            {search && (
              <button onClick={() => { setSearch(""); setSearchOpen(false); }}
                style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", background: "#d1d5db", border: "none", borderRadius: "50%", width: "20px", height: "20px", cursor: "pointer", fontSize: "12px", color: "#374151", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, fontWeight: 600 }}>✕</button>
            )}
            {searchOpen && searchSuggestions.length > 0 && (
              <div style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, background: "#fff", border: "1.5px solid #e5e7eb", borderRadius: "12px", boxShadow: "0 8px 24px rgba(0,0,0,0.12)", zIndex: 9996, overflow: "hidden" }}>
                {searchSuggestions.map(p => (
                  <div key={p._id} className="sn-suggestion-item">
                    <span style={{ fontSize: "12.5px", color: "#111827", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                    <span style={{ fontSize: "12px", color: "#6b7280", flexShrink: 0, margin: "0 8px" }}>₹{p.price}</span>
                    {!cartEnabled ? (
                      <span data-ordering-paused style={{ padding: "3px 10px", borderRadius: "6px", background: "#f3f4f6", color: "#9ca3af", fontWeight: 700, fontSize: "11px", flexShrink: 0, fontFamily: "inherit" }}>
                        Paused
                      </span>
                    ) : p.stock === 0 ? (
                      <span style={{ padding: "3px 10px", borderRadius: "6px", background: "#f3f4f6", color: "#9ca3af", fontWeight: 700, fontSize: "11px", flexShrink: 0, fontFamily: "inherit" }}>
                        Out of Stock
                      </span>
                    ) : (
                      <button
                        onMouseDown={e => { e.preventDefault(); addToCart(p._id); setSearch(""); setSearchOpen(false); }}
                        style={{ padding: "3px 10px", borderRadius: "6px", border: "none", background: "#2d8a4e", color: "#fff", fontWeight: 700, fontSize: "11px", cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>
                        + Add
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}


      {/* ── Mobile/tablet slide-in menu (hamburger) — full screen ── */}
      {showAccountMenu && (
        <div style={{ position: "fixed", inset: 0, background: "#fff", zIndex: 500, overflowY: "auto", display: "flex", flexDirection: "column" }}>
          {displayUser ? (
            <>
              {/* Logged-in header */}
              <div style={{ padding: "1.5rem 1.2rem 1.3rem", background: "linear-gradient(135deg,#1a3c2e 0%,#2d8a4e 100%)", position: "relative", flexShrink: 0 }}>
                <button onClick={() => { setShowAccountMenu(false); setProfileExpanded(false); }} style={{ position: "absolute", top: "12px", right: "12px", background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "50%", width: "32px", height: "32px", cursor: "pointer", fontSize: "18px", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
                <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "rgba(255,255,255,0.18)", border: "2px solid rgba(255,255,255,0.3)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "24px", fontWeight: 800, color: "#fff", marginBottom: "10px" }}>
                  {displayUser.name.charAt(0).toUpperCase()}
                </div>
                <div style={{ fontWeight: 800, fontSize: "16px", color: "#fff", marginBottom: "3px" }}>Hi, {displayUser.name.split(" ")[0]}!</div>
                <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.65)", wordBreak: "break-all" }}>{displayUser.email}</div>
              </div>
              {/* Nav items */}
              <nav style={{ flex: 1 }}>
                {/* Home */}
                <button onClick={() => { setShowAccountMenu(false); setProfileExpanded(false); router.push("/"); }}
                  style={{ display: "flex", alignItems: "center", gap: "14px", padding: "15px 1.4rem", color: "#1a3c2e", fontSize: "14.5px", fontWeight: 600, background: "none", border: "none", borderBottom: "1px solid #f3f4f6", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                  <span style={{ fontSize: "18px", width: "26px", textAlign: "center", flexShrink: 0 }}>🏠</span> Home
                </button>
                {/* Products */}
                <button onClick={() => { setShowAccountMenu(false); setProfileExpanded(false); router.push("/products"); }}
                  style={{ display: "flex", alignItems: "center", gap: "14px", padding: "15px 1.4rem", color: "#1a3c2e", fontSize: "14.5px", fontWeight: 600, background: "none", border: "none", borderBottom: "1px solid #f3f4f6", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                  <span style={{ fontSize: "18px", width: "26px", textAlign: "center", flexShrink: 0 }}>🛒</span> Products
                </button>
                {/* My Profile — accordion trigger */}
                <button onClick={() => setProfileExpanded(v => !v)}
                  style={{ display: "flex", alignItems: "center", gap: "14px", padding: "15px 1.4rem", color: "#2d8a4e", fontSize: "14.5px", fontWeight: 700, background: profileExpanded ? "#f0fdf4" : "none", border: "none", borderBottom: "1px solid #f3f4f6", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                  <span style={{ fontSize: "18px", width: "26px", textAlign: "center", flexShrink: 0 }}>👤</span> My Profile
                  <span style={{ marginLeft: "auto", color: "#2d8a4e", fontSize: "13px", transition: "transform .2s", display: "inline-block", transform: profileExpanded ? "rotate(90deg)" : "none" }}>›</span>
                </button>
                {/* My Profile sub-items */}
                {profileExpanded && (
                  <>
                    {([
                      { icon: "👤", label: "Profile", href: "/user/profile" },
                      { icon: "📦", label: "My Orders", href: "/user/orders" },
                      { icon: "📍", label: "Addresses", href: "/user/addresses" },
                      { icon: "❤️", label: "Wishlist", href: "/user/wishlist" },
                    ]).map(item => (
                      <Link key={item.label} href={item.href}
                        onClick={() => { setShowAccountMenu(false); setProfileExpanded(false); }}
                        style={{ display: "flex", alignItems: "center", gap: "14px", padding: "13px 1.4rem 13px 3.2rem", color: "#374151", fontSize: "14px", fontWeight: 500, background: "#fafaf9", borderBottom: "1px solid #f3f4f6", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit", textDecoration: "none" }}>
                        <span style={{ fontSize: "16px", width: "22px", textAlign: "center", flexShrink: 0 }}>{item.icon}</span>
                        {item.label}
                      </Link>
                    ))}
                  </>
                )}
                {/* About Us */}
                <button onClick={() => { setShowAccountMenu(false); setProfileExpanded(false); router.push("/about-us"); }}
                  style={{ display: "flex", alignItems: "center", gap: "14px", padding: "15px 1.4rem", color: "#1a3c2e", fontSize: "14.5px", fontWeight: 600, background: "none", border: "none", borderBottom: "1px solid #f3f4f6", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                  <span style={{ fontSize: "18px", width: "26px", textAlign: "center", flexShrink: 0 }}>🌿</span> About Us
                </button>
                {/* Our Farms */}
                <button onClick={() => { setShowAccountMenu(false); setProfileExpanded(false); router.push("/our-farms"); }}
                  style={{ display: "flex", alignItems: "center", gap: "14px", padding: "15px 1.4rem", color: "#1a3c2e", fontSize: "14.5px", fontWeight: 600, background: "none", border: "none", borderBottom: "1px solid #f3f4f6", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                  <span style={{ fontSize: "18px", width: "26px", textAlign: "center", flexShrink: 0 }}>🚜</span> Our Farms
                </button>
                {/* Contact */}
                <button onClick={() => { setShowAccountMenu(false); setProfileExpanded(false); router.push("/contact"); }}
                  style={{ display: "flex", alignItems: "center", gap: "14px", padding: "15px 1.4rem", color: "#1a3c2e", fontSize: "14.5px", fontWeight: 600, background: "none", border: "none", borderBottom: "1px solid #f3f4f6", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                  <span style={{ fontSize: "18px", width: "26px", textAlign: "center", flexShrink: 0 }}>📞</span> Contact
                </button>
              </nav>
              {/* Sign Out */}
              <div style={{ padding: "1.2rem 1.4rem", borderTop: "1px solid #f1f5f9", flexShrink: 0 }}>
                <button onClick={() => { setShowAccountMenu(false); setProfileExpanded(false); logout(); }}
                  style={{ width: "100%", padding: "13px", borderRadius: "10px", border: "1.5px solid #fecaca", background: "#fef2f2", color: "#dc2626", cursor: "pointer", fontWeight: 700, fontSize: "14px", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
                  🚪 Sign Out
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Guest header */}
              <div style={{ padding: "1.2rem 1.4rem 1rem", background: "linear-gradient(135deg,#1a3c2e 0%,#2d8a4e 100%)", flexShrink: 0, display: "flex", alignItems: "center", gap: "12px" }}>
                <img src="/logo.webp" alt="QualiFresh" style={{ height: "40px", objectFit: "contain" }} />
                <span style={{ fontWeight: 800, fontSize: "16px", color: "#fff" }}>QualiFresh</span>
                <button onClick={() => setShowAccountMenu(false)} style={{ marginLeft: "auto", background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "50%", width: "32px", height: "32px", cursor: "pointer", fontSize: "18px", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>✕</button>
              </div>
              {/* Guest nav links — no login button here, Sign In stays in navbar */}
              <nav style={{ flex: 1 }}>
                {([
                  { icon: "🏠", label: "Home", href: "/" },
                  { icon: "🛒", label: "Products", href: "/products" },
                  { icon: "🌿", label: "About Us", href: "/about-us" },
                  { icon: "🚜", label: "Our Farms", href: "/our-farms" },
                  { icon: "📞", label: "Contact", href: "/contact" },
                ]).map(item => (
                  <button key={item.label} onClick={() => { setShowAccountMenu(false); router.push(item.href); }}
                    style={{ display: "flex", alignItems: "center", gap: "14px", padding: "15px 1.4rem", color: "#1a3c2e", fontSize: "14.5px", fontWeight: 600, background: `/${activePage}` === item.href ? "#f0fdf4" : "none", border: "none", borderBottom: "1px solid #f3f4f6", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                    <span style={{ fontSize: "18px", width: "26px", textAlign: "center", flexShrink: 0 }}>{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </nav>
            </>
          )}
        </div>
      )}

      {/* ── Login modal ── */}
      {showLogin && (
        <>
          <div onClick={closeLogin} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 500, backdropFilter: "blur(3px)" }} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", background: "#fff", borderRadius: "18px", padding: "2rem", width: "clamp(300px,90vw,420px)", zIndex: 600, boxShadow: "0 24px 60px rgba(0,0,0,0.2)", maxHeight: "calc(100dvh - 40px)", overflowY: "auto" }}>
            <div style={{ textAlign: "center", marginBottom: "1.4rem", position: "relative" }}>
              <button onClick={closeLogin} style={{ position: "absolute", right: 0, top: 0, background: "none", border: "none", fontSize: "20px", cursor: "pointer", color: "#6b7280" }}>✕</button>
              <img src="/logo.webp" alt="QualiFresh" style={{ height: "80px", width: "auto", display: "block", margin: "0 auto 8px", objectFit: "contain" }} />
              <p style={{ fontSize: "13px", color: "#6b7280", margin: 0 }}>Fresh Exotic Vegetables, Delivered</p>
            </div>
            {authTab !== "forgot" && (
              <div style={{ display: "flex", background: "#f3f4f6", borderRadius: "10px", padding: "3px", marginBottom: "1.4rem" }}>
                {(["login", "register"] as const).map(t => (
                  <button key={t} onClick={() => resetAuth(t)}
                    style={{ flex: 1, padding: "9px", borderRadius: "8px", border: "none", background: authTab === t ? "#fff" : "transparent", fontWeight: authTab === t ? 700 : 500, fontSize: "13.5px", cursor: "pointer", color: authTab === t ? "#1a3c2e" : "#6b7280", boxShadow: authTab === t ? "0 1px 4px rgba(0,0,0,0.1)" : "none", transition: "all .2s", fontFamily: "inherit" }}>
                    {t === "login" ? "Sign In" : "Create Account"}
                  </button>
                ))}
              </div>
            )}
            {authError && <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "10px 12px", color: "#dc2626", fontSize: "13px", marginBottom: "12px" }}>{authError}</div>}

            {/* ── Forgot Password ── */}
            {authTab === "forgot" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ textAlign: "center", marginBottom: "4px" }}>
                  <p style={{ fontSize: "15px", fontWeight: 700, color: "#1a3c2e", margin: "0 0 4px" }}>Reset your password</p>
                  <p style={{ fontSize: "12.5px", color: "#6b7280", margin: 0 }}>Enter your email and we'll send a reset link.</p>
                </div>
                {forgotSent ? (
                  <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "10px", padding: "16px", textAlign: "center" }}>
                    <div style={{ fontSize: "28px", marginBottom: "8px" }}>✉️</div>
                    <p style={{ fontWeight: 700, color: "#166534", fontSize: "14px", margin: "0 0 4px" }}>Check your inbox!</p>
                    <p style={{ fontSize: "12.5px", color: "#6b7280", margin: 0 }}>A password reset link has been sent to <strong>{authEmail}</strong></p>
                  </div>
                ) : (
                  <>
                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "5px" }}>Email address <span style={{ color: "#ef4444" }}>*</span></label>
                      <input type="email" placeholder="your@email.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)}
                        onKeyDown={e => e.key === "Enter" && emailValid && doForgotPassword()}
                        style={{ ...inputStyle, borderColor: authEmail && !emailValid ? "#f87171" : undefined }}
                        onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = authEmail && !emailValid ? "#f87171" : "#e5e7eb")} />
                      {authEmail && !emailValid && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>Enter a valid email address</p>}
                    </div>
                    <button onClick={doForgotPassword} disabled={authLoading || !emailValid} className="sn-btn-g" style={{ padding: "13px", fontSize: "15px", opacity: authLoading || !emailValid ? 0.6 : 1 }}>
                      {authLoading ? "Sending…" : "Send Reset Link"}
                    </button>
                  </>
                )}
                <p style={{ textAlign: "center", fontSize: "13px", color: "#6b7280", margin: 0 }}>
                  <span style={{ color: "#2d8a4e", cursor: "pointer", fontWeight: 600 }} onClick={() => resetAuth("login")}>← Back to Sign In</span>
                </p>
              </div>
            ) : authTab === "login" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "5px" }}>Email address <span style={{ color: "#ef4444" }}>*</span></label>
                  <input type="email" placeholder="your@email.com" value={authEmail}
                    onChange={e => { setAuthEmail(e.target.value); setEmailFieldError(""); if (e.target.value.trim() && authPass) setAuthError(""); }}
                    style={{ ...inputStyle, borderColor: (authEmail && !emailValid) || emailFieldError ? "#f87171" : undefined }}
                    onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = (authEmail && !emailValid) || emailFieldError ? "#f87171" : "#e5e7eb")} />
                  {authEmail && !emailValid && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>Enter a valid email address</p>}
                  {emailFieldError && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>{emailFieldError}</p>}
                </div>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "5px" }}>Password <span style={{ color: "#ef4444" }}>*</span></label>
                  <div style={{ position: "relative" }}>
                    <input type={showPass ? "text" : "password"} placeholder="Your password" value={authPass}
                      onChange={e => { setAuthPass(e.target.value); setPasswordFieldError(""); if (authEmail.trim() && e.target.value) setAuthError(""); }}
                      onKeyDown={e => e.key === "Enter" && doLogin()}
                      style={{ ...inputStyle, paddingRight: "40px", borderColor: passwordFieldError ? "#f87171" : undefined }}
                      onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = passwordFieldError ? "#f87171" : "#e5e7eb")} />
                    <button type="button" onClick={() => setShowPass(v => !v)} style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", fontSize: "16px", color: "#9ca3af", padding: 0 }}>{showPass ? "🙈" : "👁"}</button>
                  </div>
                  {passwordFieldError && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>{passwordFieldError}</p>}
                </div>
                <div style={{ textAlign: "right", marginTop: "-4px" }}>
                  <span style={{ fontSize: "12.5px", color: "#2d8a4e", cursor: "pointer", fontWeight: 600 }} onClick={() => resetAuth("forgot")}>Forgot Password?</span>
                </div>
                <button onClick={doLogin} disabled={authLoading} className="sn-btn-g" style={{ padding: "13px", fontSize: "15px", opacity: authLoading ? 0.7 : 1 }}>
                  {authLoading ? "Signing in…" : "Sign In"}
                </button>
                <p style={{ textAlign: "center", fontSize: "13px", color: "#6b7280", margin: 0 }}>
                  No account? <span style={{ color: "#2d8a4e", cursor: "pointer", fontWeight: 600 }} onClick={() => resetAuth("register")}>Create one free</span>
                </p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "5px" }}>Full name <span style={{ color: "#ef4444" }}>*</span></label>
                  <input type="text" placeholder="Your full name" value={regName} onChange={e => setRegName(e.target.value)} style={{ ...inputStyle, borderColor: undefined }}
                    onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = "#e5e7eb")} />
                  {regName.trim().length > 0 && regName.trim().length < 2 && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>Name is too short</p>}
                </div>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "5px" }}>Email address <span style={{ color: "#ef4444" }}>*</span></label>
                  <input type="email" placeholder="your@email.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)} style={{ ...inputStyle, borderColor: authEmail && !emailValid ? "#f87171" : undefined }}
                    onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = authEmail && !emailValid ? "#f87171" : "#e5e7eb")} />
                  {authEmail && !emailValid && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>Enter a valid email address</p>}
                </div>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "5px" }}>Mobile number <span style={{ color: "#ef4444" }}>*</span></label>
                  <input type="tel" placeholder="10-digit mobile number" value={regPhone} onChange={e => setRegPhone(e.target.value)} style={{ ...inputStyle, borderColor: regPhone && !phoneValid ? "#f87171" : undefined }}
                    onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = regPhone && !phoneValid ? "#f87171" : "#e5e7eb")} />
                  {regPhone && !phoneValid && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>Enter a valid 10-digit Indian mobile number</p>}
                </div>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "5px" }}>Password <span style={{ color: "#ef4444" }}>*</span></label>
                  <div style={{ position: "relative" }}>
                    <input type={showPass ? "text" : "password"} placeholder="Min 6 characters" value={authPass} onChange={e => setAuthPass(e.target.value)}
                      style={{ ...inputStyle, paddingRight: "40px", borderColor: authPass && authPass.length < 6 ? "#f87171" : undefined }}
                      onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = authPass && authPass.length < 6 ? "#f87171" : "#e5e7eb")} />
                    <button type="button" onClick={() => setShowPass(v => !v)} style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", fontSize: "16px", color: "#9ca3af", padding: 0 }}>{showPass ? "🙈" : "👁"}</button>
                  </div>
                  {authPass && authPass.length < 6 && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>Password must be at least 6 characters</p>}
                </div>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600, color: "#374151", display: "block", marginBottom: "5px" }}>Confirm password <span style={{ color: "#ef4444" }}>*</span></label>
                  <div style={{ position: "relative" }}>
                    <input type={showPass2 ? "text" : "password"} placeholder="Re-enter password" value={regPass2} onChange={e => setRegPass2(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && doRegister()}
                      style={{ ...inputStyle, paddingRight: "40px", borderColor: regPass2 && regPass2 !== authPass ? "#f87171" : undefined }}
                      onFocus={e => (e.target.style.borderColor = "#2d8a4e")} onBlur={e => (e.target.style.borderColor = regPass2 && regPass2 !== authPass ? "#f87171" : "#e5e7eb")} />
                    <button type="button" onClick={() => setShowPass2(v => !v)} style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", fontSize: "16px", color: "#9ca3af", padding: 0 }}>{showPass2 ? "🙈" : "👁"}</button>
                  </div>
                  {regPass2 && regPass2 !== authPass && <p style={{ fontSize: "11.5px", color: "#ef4444", margin: "4px 0 0" }}>Passwords do not match</p>}
                </div>
                <button onClick={doRegister} disabled={authLoading} className="sn-btn-g" style={{ padding: "13px", fontSize: "15px", opacity: authLoading ? 0.7 : 1 }}>
                  {authLoading ? "Creating account…" : "Create Account"}
                </button>
              </div>
            )}
            <div style={{ textAlign: "center", marginTop: "16px", paddingTop: "16px", borderTop: "1px solid #f3f4f6" }}>
              <a href={`https://wa.me/${siteConfig.whatsapp}`} target="_blank" rel="noreferrer"
                style={{ display: "inline-flex", alignItems: "center", gap: "7px", background: "#25d366", color: "#fff", padding: "10px 20px", borderRadius: "8px", textDecoration: "none", fontWeight: 700, fontSize: "13px" }}>
                <WhatsAppIcon size={16} /> Order via WhatsApp instead
              </a>
            </div>
          </div>
        </>
      )}
    </>
  );
}
