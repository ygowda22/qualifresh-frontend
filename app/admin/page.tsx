"use client";
import { useEffect, useState, useRef, lazy, Suspense } from "react";
import Pagination from "./Pagination";
import OrderEditPanel, { type EditableOrder } from "./OrderEditPanel";
import NewOrderPanel from "./NewOrderPanel";
import AdminActionButton from "./AdminActionButton";
import CustomerName from "./CustomerName";
import AdminDialog from "./AdminDialog";
import ReviewsTab, { type ReviewRow } from "./reviews/ReviewsTab";
import { slugify, slugOwner } from "./slug";
import { matchesUser } from "./userSearch";
import { listText, isWeighed, type ProductUnitInfo } from "../lib/orderItemText";
import { englishSlotLabel, loadDeliveryConfig, FALLBACK_DELIVERY_CONFIG, type DeliveryConfig } from "../lib/deliverySlots";
import { orderedParts, deliveryParts, deliveryFilterOptions, matchesDelivery } from "./deliveryFilter";
import { orderedDay, orderTime } from "./orderedDay";
// Invoice preview + PDF/QR libraries load only when a PDF button is clicked
const InvoicePreview = lazy(() => import("./invoice/InvoicePreview"));
import { siteConfig } from "../../src/config/site";
import { cldImg } from "../lib/img";
import { useOrderingEnabled, setOrderingEnabledLocal } from "../lib/storeSettings";
import { showNewTag, newTagOn, newUntilText, newUntilPreview, NewMarker } from "../lib/newTag";
import SalesDashboard from "./dashboard/SalesDashboard";

const API = "/backend";
// Primary "+ Add …" header button (Products "+ Add Product", Orders "+ New order"): one style for both.
const ADD_BTN_STYLE: React.CSSProperties = { padding: "10px 20px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "10px", fontWeight: 700, fontSize: "13.5px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" };

// ── Default Farm Photos ──────────────────────────────────────────────────────
interface FarmPhoto { id: string; title: string; description: string; imageUrl: string; }

// ── Custom Categories ─────────────────────────────────────────────────────────
interface CustomCategory { id: string; key: string; label: string; image: string; color: string; icon: string; }
const CAT_COLOR_OPTIONS = ["#1d4ed8","#16a34a","#15803d","#b91c1c","#0d9488","#ca8a04","#7c3aed","#b45309","#db2777","#0369a1"];

const DEFAULT_FARM_PHOTOS: FarmPhoto[] = [];

// ── Testimonials ─────────────────────────────────────────────────────────────
interface TestimonialImage { url: string; alt: string; }
interface Testimonial { id: string; name: string; role: string; message: string; rating: number; avatarUrl: string; images: TestimonialImage[]; location: string; isActive: boolean; sortOrder: number;
  verified?: boolean; orderNumber?: string; } // made from a customer review (Reviews → Approve)
const DEFAULT_TESTIMONIALS: Testimonial[] = [];

// ── Helpers ──────────────────────────────────────────────────────────────────
// Every admin image upload is converted to WebP by the backend; it only accepts these.
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
/** Backend/proxy error message for a failed upload response (e.g. 400 "Please upload a JPG, PNG or WebP image"). */
async function uploadErrorMessage(r: Response): Promise<string> {
  const d = await r.json().catch(() => ({}));
  return d?.message || d?.error || `Upload failed (${r.status})`;
}
function fmtDate(d: string) { return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); }

// Some historical orders have a delivery slot stored in a non-English locale
// (captured verbatim from whatever the customer's device sent at checkout).
// This is an app-generated label — not customer-entered free text — so it's
// safe to normalize for display without touching the stored value or any
// real customer data (names, addresses, notes). Known translations → shared map.
function slotLabel(slot: string) { return englishSlotLabel(slot); }

const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b", confirmed: "#3b82f6", out_for_delivery: "#8b5cf6",
  delivered: "#16a34a", cancelled: "#ef4444",
};
const STATUS_LABELS: Record<string, string> = {
  pending: "Pending", confirmed: "Confirmed", out_for_delivery: "Out for Delivery",
  delivered: "Delivered", cancelled: "Cancelled",
};

// ── Order items list (table cell + expanded card) ────────────────────────────
function OrderItems({ items, products }: { items: any[] | undefined; products?: Map<string, ProductUnitInfo> }) {
  if (!Array.isArray(items) || items.length === 0) return <span style={{ fontSize: "12px", color: "#9ca3af" }}>—</span>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "3px", minWidth: 0 }}>
      {items.map((i: any, idx: number) => { const t = listText(i, i.productId ? products?.get(String(i.productId)) : undefined); return (
        <div key={idx} style={{ fontSize: "12px", color: "#374151", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: "8px", alignItems: "baseline", paddingBottom: idx < items.length - 1 ? "3px" : 0, borderBottom: idx < items.length - 1 ? "1px dashed #f1f5f9" : "none" }}>
          <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
            {i.name}{i.variant ? <span style={{ color: "#9ca3af", fontSize: "11px" }}> ({i.variant})</span> : ""}
            <span style={{ color: "#6b7280" }}>{t ? ` · ${t.qty}` : ` ×${i.quantity}`}</span>
          </span>
          <span className="qf-item-ea" style={{ color: "#9ca3af", fontSize: "11px", whiteSpace: "nowrap" }}>{t ? t.rate : `₹${i.price}/ea`}</span>
          <span style={{ fontWeight: 700, color: "#111827", whiteSpace: "nowrap" }}>₹{(i.price * (isWeighed(i) ? i.weightKg : i.quantity)).toFixed(0)}</span>
        </div>
      ); })}
    </div>
  );
}

function ProductThumb({ url }: { url?: string }) {
  return url ? (
    <img src={cldImg(url, 100)} alt="" loading="lazy" style={{ width: "44px", height: "44px", borderRadius: "8px", objectFit: "cover", flexShrink: 0, display: "block" }} />
  ) : (
    <div style={{ width: "44px", height: "44px", borderRadius: "8px", background: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", flexShrink: 0 }}>🥬</div>
  );
}

function ProductStatus({ active }: { active: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "3px", alignItems: "flex-start" }}>
      <span style={{ background: active ? "#f0fdf4" : "#fef2f2", color: active ? "#16a34a" : "#ef4444", fontSize: "11.5px", padding: "3px 9px", borderRadius: "6px", fontWeight: 600, whiteSpace: "nowrap" }}>
        {active ? "Active" : "Inactive"}
      </span>
      {!active && <span style={{ fontSize: "10px", color: "#92400e", whiteSpace: "nowrap" }}>Hidden from users</span>}
    </div>
  );
}

// ── Input helper ─────────────────────────────────────────────────────────────
function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: "12px" }}>
      <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
        {label}{required && <span style={{ color: "#ef4444" }}> *</span>}
      </label>
      {children}
    </div>
  );
}
const inputStyle: React.CSSProperties = { width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13.5px", boxSizing: "border-box", background: "#fff", color: "#111827" };

const ADMIN_TABS = ["dashboard", "orders", "products", "users", "reviews", "settings"] as const;
type AdminTab = typeof ADMIN_TABS[number];

/** Keep the first visible row in view when the page size changes. */
function pageForNewSize(page: number, oldSize: number, newSize: number) {
  return Math.floor((page * oldSize) / newSize);
}

// ═══════════════════════════════════════════════════════════════════════════════
export default function AdminPage() {
  const [token, setToken]       = useState<string | null>(null);
  const [tab, setTab]           = useState<AdminTab>("dashboard");
  const [loginEmail, setLE]     = useState("");
  const [loginPass, setLP]      = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [loading, setLoading]   = useState(false);
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [toast, setToast]       = useState<{ msg: string; ok: boolean } | null>(null);
  const [prodSearch, setProdSearch] = useState("");
  const [prodPage, setProdPage]     = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copied, setCopied]           = useState<string | null>(null);
  const [imgKey, setImgKey]           = useState(0); // bumped after each upload to force img remount
  const [prodLoading, setProdLoading] = useState(false);
  const [prodError, setProdError]     = useState<string | null>(null);

  // ── Settings state ─────────────────────────────────────────────────────────
  // Store ordering switch — a server setting for every customer (shared reader, refreshed every 60 s)
  const cartEnabled = useOrderingEnabled();
  const [orderingSaving, setOrderingSaving] = useState(false);
  // Monthly revenue target for the Dashboard (Settings card; saved on the server by its own Save button)
  const [salesTarget, setSalesTarget]           = useState<number | null | undefined>(undefined); // undefined = not loaded
  const [salesTargetInput, setSalesTargetInput] = useState("");
  const [salesTargetSaving, setSalesTargetSaving] = useState(false);
  const [nudgeSig, setNudgeSig]                 = useState<string | undefined>(undefined); // undefined = not loaded
  const [nudgeSigInput, setNudgeSigInput]       = useState("");
  const [nudgeSigSaving, setNudgeSigSaving]     = useState(false);
  const [farmPhotos, setFarmPhotos]     = useState<FarmPhoto[]>(DEFAULT_FARM_PHOTOS);
  const [showFarmModal, setShowFarmModal] = useState(false);
  const [editingFarm, setEditingFarm]   = useState<FarmPhoto | null>(null);
  const [farmForm, setFarmForm]         = useState({ title: "", description: "", imageUrl: "" });
  const [farmUploadError, setFarmUploadError] = useState<string | null>(null);
  const [farmUploading, setFarmUploading]     = useState(false);
  const farmFileRef = useRef<HTMLInputElement>(null);

  // ── Category state ──────────────────────────────────────────────────────────
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, { label?: string; image?: string; color?: string; icon?: string }>>({});
  const [showCatModal,  setShowCatModal]  = useState(false);
  const [editingCat,    setEditingCat]    = useState<CustomCategory | null>(null);
  const [editingStaticKey, setEditingStaticKey] = useState<string | null>(null);
  const [catForm,       setCatForm]       = useState({ label: "", image: "", color: CAT_COLOR_OPTIONS[0], icon: "🥦" });
  const [catUploadError, setCatUploadError] = useState<string | null>(null);
  const [catUploading,  setCatUploading]  = useState(false);
  const catFileRef = useRef<HTMLInputElement>(null);

  // ── Testimonials state ────────────────────────────────────────────────────
  const [testimonials, setTestimonials]         = useState<Testimonial[]>(DEFAULT_TESTIMONIALS);
  const [showTestiModal, setShowTestiModal]     = useState(false);
  const [editingTesti, setEditingTesti]         = useState<Testimonial | null>(null);
  const [testiForm, setTestiForm]               = useState<{ name: string; role: string; message: string; rating: number; avatarUrl: string; images: TestimonialImage[]; location: string; isActive: boolean; sortOrder: number }>({ name: "", role: "", message: "", rating: 5, avatarUrl: "", images: [], location: "", isActive: true, sortOrder: 0 });
  const [testiPhotosUploading, setTestiPhotosUploading] = useState(false);
  const testiPhotosFileRef = useRef<HTMLInputElement>(null);
  const [testiUploadError, setTestiUploadError] = useState<string | null>(null);
  const [testiUploading, setTestiUploading]     = useState(false);
  const testiFileRef = useRef<HTMLInputElement>(null);

  // ── Customer reviews ──────────────────────────────────────────────────────
  const [reviewBadge, setReviewBadge]           = useState(0);  // to approve + private feedback not followed up
  const [reviewsReload, setReviewsReload]       = useState(0);  // bump → the Reviews tab reloads
  const [approvingReview, setApprovingReview]   = useState<ReviewRow | null>(null); // testimonial popup in "approve" mode
  const [askForReviews, setAskForReviews]       = useState<boolean | undefined>(undefined); // Settings switch; undefined = not loaded
  const [askSaving, setAskSaving]               = useState(false);

  function copyText(text: string, key: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    });
  }

  // Data
  const [orders, setOrders]     = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [users, setUsers]       = useState<any[]>([]);

  // User modal
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser,   setEditingUser]   = useState<any>(null);
  const [userForm,      setUserForm]      = useState({ name: "", email: "", phone: "", password: "", isActive: true });
  const [userFormErr,   setUserFormErr]   = useState("");
  const [userSaving,    setUserSaving]    = useState(false);

  // Product modal
  const [showProdModal, setShowProdModal] = useState(false);
  const [editProd, setEditProd]           = useState<any>(null);
  const [prodForm, setProdForm]           = useState<any>({});
  const [uploading, setUploading]         = useState(false);
  const [savingProd, setSavingProd]       = useState(false);
  // Add Product: the slug follows the name until the admin edits the slug (Edit Product: never automatic)
  const [slugTouched, setSlugTouched]     = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Order filter + pagination
  const [orderFilter, setOrderFilter] = useState("all");
  // Delivery filter: "all" | "date:YYYY-MM-DD" | "day:<key>"; days from the delivery config (built-in default until loaded)
  const [deliveryFilter, setDeliveryFilter] = useState("all");
  const [deliveryCfg, setDeliveryCfg]       = useState<DeliveryConfig>(FALLBACK_DELIVERY_CONFIG);
  const [deliveryNow, setDeliveryNow]       = useState<number | null>(null); // client clock, for "today" in India time
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) setDeliveryNow(Date.now()); });
    loadDeliveryConfig().then(({ config }) => { if (!cancelled) { setDeliveryCfg(config); setDeliveryNow(Date.now()); } });
    return () => { cancelled = true; };
  }, []);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderPage, setOrderPage]     = useState(0);
  const [orderPageSize, setOrderPageSize] = useState(10);
  const [prodPageSize, setProdPageSize]   = useState(10);
  const [userPage, setUserPage]       = useState(0);
  const [userPageSize, setUserPageSize] = useState(10);
  const [userSearch, setUserSearch]   = useState("");
  const [expandedOrders, setExpandedOrders] = useState<Set<string>>(() => new Set());
  // Edit order panel (focus returns to the Edit button that opened it)
  const [editingOrder, setEditingOrder] = useState<EditableOrder | null>(null);
  const editReturnRef = useRef<HTMLElement | null>(null);
  // New order panel (focus returns to the "+ New order" button)
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const newOrderReturnRef = useRef<HTMLElement | null>(null);
  // Invoice preview (focus returns to the PDF button that opened it)
  const [invoiceOrder, setInvoiceOrder] = useState<EditableOrder | null>(null);
  const productUnits = new Map<string, ProductUnitInfo>(products.map(p => [String(p._id), p])); // units for item wording
  const invoiceReturnRef = useRef<HTMLElement | null>(null);
  function openInvoice(o: EditableOrder, e: React.MouseEvent<HTMLElement>) { invoiceReturnRef.current = e.currentTarget; setInvoiceOrder(o); }
  function closeInvoice() { setInvoiceOrder(null); setTimeout(() => invoiceReturnRef.current?.focus(), 0); }
  const ordersTopRef   = useRef<HTMLDivElement>(null);
  const productsTopRef = useRef<HTMLDivElement>(null);
  const usersTopRef    = useRef<HTMLDivElement>(null);

  // ── Tab + list page live in the URL (?tab=orders&page=7) ──────────────────
  // Read with window.location (not useSearchParams, which would need a Suspense
  // boundary around this whole client page) and written with history.pushState,
  // which Next.js integrates with its router. popstate restores tab/page on Back.
  const [urlReady, setUrlReady] = useState(false);
  useEffect(() => {
    function readUrl() {
      const q = new URLSearchParams(window.location.search);
      const t = q.get("tab");
      const nextTab: AdminTab = t && (ADMIN_TABS as readonly string[]).includes(t) ? (t as AdminTab) : "dashboard";
      const p = Math.max(0, (parseInt(q.get("page") || "1", 10) || 1) - 1);
      setTab(nextTab);
      if (nextTab === "orders") setOrderPage(p);
      else if (nextTab === "products") setProdPage(p);
      else if (nextTab === "users") setUserPage(p);
    }
    readUrl();
    setUrlReady(true);
    window.addEventListener("popstate", readUrl);
    return () => window.removeEventListener("popstate", readUrl);
  }, []);
  const urlPage = tab === "orders" ? orderPage : tab === "products" ? prodPage : tab === "users" ? userPage : 0;
  useEffect(() => {
    if (!urlReady) return;
    const q = new URLSearchParams(window.location.search);
    if (tab === "dashboard") q.delete("tab"); else q.set("tab", tab);
    if (urlPage > 0) q.set("page", String(urlPage + 1)); else q.delete("page");
    const qs = q.toString() ? `?${q.toString()}` : "";
    if (qs !== window.location.search) window.history.pushState(null, "", `${window.location.pathname}${qs}`);
  }, [urlReady, tab, urlPage]);

  function toggleOrderItems(id: string) {
    setExpandedOrders(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  useEffect(() => {
    document.title = "Admin Panel — QualiFresh";
    const t = localStorage.getItem("qf_admin_token");
    if (t) setToken(t);
    // Load settings from localStorage
    const farmSetting = localStorage.getItem("qf_farm_photos");
    if (farmSetting) { try { setFarmPhotos(JSON.parse(farmSetting)); } catch {} }
    // Also load from API (overrides localStorage when backend is available)
    fetch(`${API}/api/farms`)
      .then(r => r.ok ? r.json() : null)
      .then((data: any[]) => {
        if (!data || !Array.isArray(data)) return;
        const mapped: FarmPhoto[] = data.map(p => ({ id: p._id, title: p.title || "", description: p.description || "", imageUrl: p.imageUrl }));
        if (mapped.length > 0) {
          setFarmPhotos(mapped);
          localStorage.setItem("qf_farm_photos", JSON.stringify(mapped));
        }
      })
      .catch(() => {});
    const catSetting = localStorage.getItem("qf_custom_categories");
    if (catSetting) { try { setCustomCategories(JSON.parse(catSetting)); } catch {} }
    const overrideSetting = localStorage.getItem("qf_category_overrides");
    if (overrideSetting) { try { setCategoryOverrides(JSON.parse(overrideSetting)); } catch {} }
    // Load categories from MongoDB (overwrites localStorage when backend is available)
    fetch(`${API}/api/categories`)
      .then(r => r.ok ? r.json() : null)
      .then((data: any[]) => {
        if (!data || !Array.isArray(data) || data.length === 0) return;
        const overrides: Record<string, { label: string; image: string; color: string; icon: string }> = {};
        const customs: CustomCategory[] = [];
        for (const c of data) {
          if (c.isCustom) {
            customs.push({ id: c._id, key: c.key, label: c.label, image: c.imageUrl || "", color: c.color, icon: c.icon });
          } else {
            overrides[c.key] = { label: c.label, image: c.imageUrl || "", color: c.color, icon: c.icon };
          }
        }
        setCustomCategories(customs);
        setCategoryOverrides(overrides);
        localStorage.setItem("qf_custom_categories", JSON.stringify(customs));
        localStorage.setItem("qf_category_overrides", JSON.stringify(overrides));
      })
      .catch(() => {});
  }, []);

  function showToast(msg: string, ok = true) {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  }

  const authHeaders = () => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });

  async function doLogin() {
    setLoginErr(""); setLoading(true);
    try {
      const r = await fetch(`${API}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: loginEmail, password: loginPass }) });
      const d = await r.json();
      if (!r.ok) { setLoginErr(d.message || "Login failed"); return; }
      localStorage.setItem("qf_admin_token", d.token);
      setToken(d.token);
    } catch { setLoginErr("Network error"); }
    finally { setLoading(false); }
  }

  function logout() { localStorage.removeItem("qf_admin_token"); setToken(null); }

  // ── Load data when logged in ───────────────────────────────────────────────
  useEffect(() => {
    if (!token) return;
    loadOrders(); loadProducts(); loadUsers(); loadTestimonials();
  }, [token]);

  function loadTestimonials() {
    fetch(`${API}/api/testimonials/all`, { headers: authHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then((data: any[]) => {
        if (!data || !Array.isArray(data)) return;
        setTestimonials(data.map(t => ({ id: t._id, name: t.name, role: t.role, message: t.message, rating: t.rating, avatarUrl: t.avatarUrl, images: t.images || [], location: t.location, isActive: t.isActive, sortOrder: t.sortOrder,
          ...(t.verified ? { verified: true, orderNumber: t.orderNumber } : {}) })));
      })
      .catch(() => {});
  }

  // ── Customer reviews: menu badge, Settings switch, approve / hide ─────────
  function loadReviewBadge() {
    fetch(`${API}/api/admin/reviews/count`, { headers: authHeaders(), cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d && typeof d.badge === "number") setReviewBadge(d.badge); })
      .catch(() => {});
  }
  useEffect(() => { if (token) loadReviewBadge(); }, [token, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!token || tab !== "settings") return;
    let off = false;
    fetch(`${API}/api/admin/reviews/settings`, { headers: authHeaders(), cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!off && d && typeof d.askForReviews === "boolean") setAskForReviews(d.askForReviews); })
      .catch(() => {});
    return () => { off = true; };
  }, [token, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  // Saved on the server immediately (like the ordering switch); reverts if it fails.
  async function toggleAskForReviews() {
    if (askSaving || askForReviews === undefined) return;
    const next = !askForReviews;
    setAskSaving(true); setAskForReviews(next);
    try {
      const r = await fetch(`${API}/api/admin/reviews/settings`, { method: "PUT", headers: authHeaders(), body: JSON.stringify({ askForReviews: next }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || typeof d.askForReviews !== "boolean") throw new Error(d.message || `Save failed (${r.status})`);
      setAskForReviews(d.askForReviews);
      showToast(d.askForReviews ? "✓ Customers will be asked for reviews" : "✓ Customers won't be asked for reviews");
    } catch (err) {
      setAskForReviews(!next);
      showToast(`✗ Could not change the setting: ${(err instanceof Error && err.message) || "network error"}`, false);
    } finally { setAskSaving(false); }
  }
  /** Reviews → Approve: the usual testimonial popup, pre-filled; message + stars are the customer's (read-only). */
  function openApproveReview(r: ReviewRow) {
    setEditingTesti(null);
    setApprovingReview(r);
    setTestiForm({ name: r.displayName, role: "", message: r.text, rating: r.rating, avatarUrl: "", images: [], location: r.city, isActive: true, sortOrder: 0 });
    setTestiUploadError(null);
    setShowTestiModal(true);
  }
  /** Published → Hide: the testimonial's Active switch off (same save as the Edit popup). */
  async function hideTestimonial(id: string) {
    const t = testimonials.find(x => x.id === id);
    if (!t) return;
    const body = { name: t.name, role: t.role, message: t.message, rating: t.rating, avatarUrl: t.avatarUrl, images: t.images, location: t.location, isActive: false, sortOrder: t.sortOrder };
    try {
      const r = await fetch(`${API}/api/testimonials/${id}`, { method: "PUT", headers: authHeaders(), body: JSON.stringify(body) });
      if (!r.ok) throw new Error();
      setTestimonials(prev => prev.map(x => (x.id === id ? { ...x, isActive: false } : x)));
      showToast("✓ Hidden from the website");
      loadReviewBadge();
    } catch { showToast("✗ Could not hide it — is the backend running?", false); }
  }

  async function loadOrders() {
    try {
      const r = await fetch(`${API}/api/orders`, { headers: authHeaders() });
      if (r.ok) setOrders(await r.json());
    } catch {}
  }
  async function loadProducts() {
    setProdLoading(true);
    setProdError(null);
    try {
      const r = await fetch(`${API}/api/products/admin/all`, { headers: authHeaders() });
      if (!r.ok) {
        if (r.status === 401) { logout(); return; } // token expired — force re-login
        const d = await r.json().catch(() => ({}));
        setProdError(d.message || `Server error (${r.status})`);
        return;
      }
      const data = await r.json();
      setProducts(data);
    } catch (e: any) {
      setProdError("Network error — is the backend running?");
    } finally {
      setProdLoading(false);
    }
  }
  async function loadUsers() {
    try {
      const r = await fetch(`${API}/api/admin/users`, { headers: authHeaders() });
      if (r.ok) setUsers(await r.json());
    } catch {}
  }

  async function updateOrderStatus(id: string, status: string) {
    const r = await fetch(`${API}/api/orders/${id}/status`, { method: "PUT", headers: authHeaders(), body: JSON.stringify({ status }) });
    if (r.ok) {
      // Trigger backend notification (email + SMS) after status change
      try {
        await fetch(`${API}/api/orders/${id}/notify`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ status }) });
      } catch {}
    }
    loadOrders();
    showToast(`✓ Order status updated to ${STATUS_LABELS[status] || status}`);
  }

  // ── Edit order (items: pending / confirmed / out for delivery; delivery date: every status) ──
  function openEditOrder(o: EditableOrder, e: React.MouseEvent<HTMLElement>) {
    editReturnRef.current = e.currentTarget;
    setEditingOrder(o);
  }
  function closeEditOrder() {
    setEditingOrder(null);
    setTimeout(() => editReturnRef.current?.focus(), 0);
  }
  // in place: page, filter, search and scroll stay (the item-edit response has no createdBy: keep the row's)
  const replaceOrder = (updated: EditableOrder) =>
    setOrders(prev => prev.map(o => (o._id === updated._id ? { ...updated, createdBy: updated.createdBy ?? o.createdBy } : o)));
  function onOrderEdited(updated: EditableOrder) {
    replaceOrder(updated);
    closeEditOrder();
    showToast(`✓ Order ${updated.orderNumber} updated`);
  }

  // ── New order (entered by an admin) ───────────────────────────────────────
  function openNewOrder(e: React.MouseEvent<HTMLElement>) {
    newOrderReturnRef.current = e.currentTarget;
    setNewOrderOpen(true);
  }
  function closeNewOrder() {
    setNewOrderOpen(false);
    setTimeout(() => newOrderReturnRef.current?.focus(), 0);
  }
  // Sales dashboard → "Recent orders" tap: show that order in the Orders tab (searched by its number,
  // other order filters cleared, its items opened on phones).
  function openOrderFromDashboard(o: { id: string; orderNumber: string }) {
    setOrderSearch(o.orderNumber); setOrderFilter("all"); setDeliveryFilter("all"); setOrderPage(0);
    setExpandedOrders(new Set([o.id]));
    setTab("orders");
    window.scrollTo({ top: 0 });
  }
  function onOrderCreated(created: EditableOrder) {
    setNewOrderOpen(false);
    setOrders(prev => [created, ...prev.filter(o => o._id !== created._id)]);
    // show it at the top of the list
    setOrderSearch(""); setOrderFilter("all"); setDeliveryFilter("all"); setOrderPage(0);
    ordersTopRef.current?.scrollIntoView?.({ block: "start" });
    showToast(`✓ ${created.orderNumber} added`);
  }
  function editExistingFromNew(id: string) {
    setNewOrderOpen(false);
    const o = orders.find(x => x._id === id);
    if (!o) { showToast("That order isn't in the loaded list — search for it and use Edit", false); return; }
    // The New order panel just went one step back in the browser history; open Edit only after that
    // "back" has happened, or the Edit panel would take it as the back button and close at once.
    let opened = false;
    const go = () => { if (opened) return; opened = true; window.removeEventListener("popstate", go); editReturnRef.current = newOrderReturnRef.current; setEditingOrder(o); };
    window.addEventListener("popstate", go);
    setTimeout(go, 400);
  }
  async function reloadOrderForEdit(id: string) {
    try {
      const r = await fetch(`${API}/api/orders`, { headers: authHeaders() });
      if (r.status === 401) { logout(); return null; }
      if (!r.ok) return null;
      const list: EditableOrder[] = await r.json();
      setOrders(list);
      return list.find(o => o._id === id) || null;
    } catch { return null; }
  }

  async function deleteOrder(id: string, orderNumber: string) {
    if (!confirm(`Delete order ${orderNumber}? This cannot be undone.`)) return;
    setOrders(prev => prev.filter(o => o._id !== id)); // optimistic remove
    try {
      const r = await fetch(`${API}/api/orders/${id}`, { method: "DELETE", headers: authHeaders() });
      if (r.ok) {
        showToast("✓ Order deleted");
      } else {
        loadOrders(); // revert on failure
        showToast("Failed to delete order", false);
      }
    } catch {
      loadOrders(); // revert on network error
      showToast("Network error — order not deleted", false);
    }
  }

  async function deleteUser(id: string) {
    if (!confirm("Delete this user? This cannot be undone.")) return;
    await fetch(`${API}/api/admin/users/${id}`, { method: "DELETE", headers: authHeaders() });
    const remaining = filteredUsers.length - 1;
    const newTotalPages = Math.max(1, Math.ceil(remaining / userPageSize));
    setUserPage(p => Math.min(p, newTotalPages - 1));
    loadUsers();
  }

  function openAddUser() {
    setEditingUser(null);
    setUserForm({ name: "", email: "", phone: "", password: "", isActive: true });
    setUserFormErr("");
    setShowUserModal(true);
  }

  function openEditUser(u: any) {
    setEditingUser(u);
    setUserForm({ name: u.name || "", email: u.email || "", phone: u.phone || "", password: "", isActive: u.isActive !== false });
    setUserFormErr("");
    setShowUserModal(true);
  }

  async function saveUser() {
    setUserFormErr("");
    if (!userForm.name.trim()) { setUserFormErr("Name is required"); return; }
    if (!userForm.email.trim()) { setUserFormErr("Email is required"); return; }
    if (!editingUser && !userForm.password) { setUserFormErr("Password is required for new users"); return; }
    setUserSaving(true);
    try {
      const payload: any = { name: userForm.name.trim(), email: userForm.email.trim(), phone: userForm.phone.trim(), isActive: userForm.isActive };
      if (userForm.password) payload.password = userForm.password;
      const url = editingUser ? `${API}/api/admin/users/${editingUser._id}` : `${API}/api/admin/users`;
      const method = editingUser ? "PUT" : "POST";
      const r = await fetch(url, { method, headers: authHeaders(), body: JSON.stringify(payload) });
      const d = await r.json();
      if (!r.ok) { setUserFormErr(d.message || "Save failed"); return; }
      setShowUserModal(false);
      loadUsers();
      showToast(editingUser ? "User updated" : "User created");
    } catch { setUserFormErr("Network error"); }
    finally { setUserSaving(false); }
  }

  async function deleteProduct(id: string) {
    if (!confirm("Delete this product?")) return;
    await fetch(`${API}/api/products/${id}`, { method: "DELETE", headers: authHeaders() });
    loadProducts();
  }

  async function uploadImage(file: File): Promise<{ url: string; publicId: string }> {
    const fd = new FormData();
    fd.append("image", file);
    if (prodForm.slug) fd.append("slug", prodForm.slug);
    const r = await fetch(`/api/upload`, {
      method:  "POST",
      headers: { Authorization: `Bearer ${token}` },
      body:    fd,
    });
    if (!r.ok) throw new Error(await uploadErrorMessage(r));
    const d = await r.json();
    return { url: d.url, publicId: d.filename };
  }

  function openAddProduct() {
    setEditProd(null);
    setProdForm({ name: "", slug: "", category: "other", description: "", quantityLabel: "", unit: "gm", price: "", priceUnit: "per_unit", stock: "", isImported: false, isActive: true, imageUrl: "", showNewTag: true });
    setSlugTouched(false);
    setUploadError(null);
    setShowProdModal(true);
  }

  function openEditProduct(p: any) {
    setEditProd(p);
    setProdForm({ ...p, price: String(p.price), stock: String(p.stock), showNewTag: newTagOn(p) });
    setSlugTouched(true);
    setUploadError(null);
    setShowProdModal(true);
  }

  // Slug as it will be saved: an existing product's untouched slug is kept exactly; anything else is cleaned.
  const slugToSave = (f: { slug?: string }) => (editProd && f.slug === editProd.slug ? String(f.slug) : slugify(f.slug || ""));
  function onProdNameChange(name: string) {
    setProdForm((f: typeof prodForm) => ({ ...f, name, ...(slugTouched ? {} : { slug: slugify(name) }) }));
  }
  function onProdSlugChange(slug: string) {
    setProdForm((f: typeof prodForm) => ({ ...f, slug }));
    setSlugTouched(!!editProd || slug !== ""); // Add Product: clearing the slug goes back to following the name
  }
  function onProdSlugBlur() {
    setProdForm((f: typeof prodForm) => ({ ...f, slug: slugToSave(f) }));
  }
  const slugTakenBy = showProdModal ? slugOwner(slugToSave(prodForm), products, editProd?._id) : undefined;

  async function saveProd() {
    if (uploading) { showToast("Wait for the image upload to finish first", false); return; }
    if (savingProd) return; // guard against double-submit firing two create/update requests
    const name = String(prodForm.name || "").trim(); // leading/trailing spaces never saved
    const slug = slugToSave(prodForm);
    if (!name || !slug || !prodForm.price) {
      showToast("Name, slug, and price are required", false); return;
    }
    if (slugOwner(slug, products, editProd?._id)) {
      showToast(`The slug "${slug}" is already used by another product. Change it to save.`, false); return;
    }
    if (!prodForm.quantityLabel || !prodForm.quantityLabel.trim()) {
      showToast("Quantity Label is required", false); return;
    }
    setSavingProd(true);
    try {
      // Strip cache-bust timestamp before storing in DB — only the clean Supabase public URL should be persisted
      const cleanImageUrl = prodForm.imageUrl ? prodForm.imageUrl.split("?")[0] : "";
      const body = { ...prodForm, name, slug, imageUrl: cleanImageUrl, price: Number(prodForm.price), stock: Number(prodForm.stock) };
      const r = editProd
        ? await fetch(`${API}/api/products/${editProd._id}`, { method: "PUT", headers: authHeaders(), body: JSON.stringify(body) })
        : await fetch(`${API}/api/products`, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        showToast(d.error || d.message || "Failed to save product", false);
        return;
      }
      localStorage.setItem("qf_products_updated", Date.now().toString());
      await loadProducts(); // load fresh data BEFORE closing so list is ready instantly
      setImgKey(k => k + 1); // force all product images to re-fetch from server
      setShowProdModal(false);
      showToast(editProd ? "✓ Product updated — list refreshed!" : "✓ Product added — list refreshed!");
    } finally {
      setSavingProd(false);
    }
  }

  const ALLOWED_MIME = ["image/jpeg","image/png","image/webp"];
  const ALLOWED_EXT  = [".jpg",".jpeg",".png",".webp"];
  const TESTI_ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];
  const TESTI_ALLOWED_EXT  = [".jpg", ".jpeg", ".png", ".webp"];

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const ext      = (file.name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
    const basename = file.name.slice(0, file.name.length - ext.length); // filename without extension

    // ── 1. Validate file type ─────────────────────────────────────────────────
    if (!ALLOWED_MIME.includes(file.type) || !ALLOWED_EXT.includes(ext)) {
      setUploadError(`"${file.name}" is not a valid image. Please upload a JPG, PNG, or WebP file.`);
      e.target.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("File is too large — maximum size is 10 MB.");
      e.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const { url, publicId } = await uploadImage(file);
      // Append cache-bust so the browser fetches the new image immediately in the product list
      const cacheBustedUrl = `${url}?t=${Date.now()}`;
      setProdForm((f: any) => ({ ...f, imageUrl: cacheBustedUrl, imagePublicId: publicId }));
      // If editing an existing product, persist imageUrl to DB immediately so the list refreshes correctly
      if (editProd?._id) {
        await fetch(`${API}/api/products/${editProd._id}`, {
          method: "PUT",
          headers: authHeaders(),
          // NEW tag tickbox left out: it is only applied by "Save Changes"
          body: JSON.stringify({ ...prodForm, showNewTag: undefined, imageUrl: url, imagePublicId: publicId, price: Number(prodForm.price), stock: Number(prodForm.stock) }),
        });
      }
      localStorage.setItem("qf_products_updated", Date.now().toString());
      await loadProducts();
      setImgKey(k => k + 1); // force all product img elements to remount → always fetches fresh
      showToast(`✓ Image saved as ${url.split("/").pop()}`);
    } catch (err: any) {
      setUploadError(err.message || "Upload failed — please try again.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  // ── Settings helpers ───────────────────────────────────────────────────────
  // Ordering switch: saved on the server immediately (not by "Save Settings"); reverts if it fails.
  async function toggleOrdering() {
    if (orderingSaving) return;
    const next = !cartEnabled;
    setOrderingSaving(true);
    setOrderingEnabledLocal(next);
    try {
      const r = await fetch(`${API}/api/store-settings`, { method: "PUT", headers: authHeaders(), body: JSON.stringify({ orderingEnabled: next }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || typeof d.orderingEnabled !== "boolean") throw new Error(d.message || `Save failed (${r.status})`);
      setOrderingEnabledLocal(d.orderingEnabled);
      showToast(d.orderingEnabled ? "✓ Ordering is ON for all customers" : "✓ Ordering paused for all customers");
    } catch (err) {
      setOrderingEnabledLocal(!next);
      showToast(`✗ Could not change ordering: ${(err instanceof Error && err.message) || "network error"}`, false);
    } finally {
      setOrderingSaving(false);
    }
  }

  // Monthly revenue target (Dashboard target bar): GET/PUT /api/admin/sales-target, whole rupees or none.
  useEffect(() => {
    if (!token || tab !== "settings") return;
    let off = false;
    fetch(`${API}/api/admin/sales-target`, { headers: authHeaders() })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!off && d && "monthlyRevenueTarget" in d) { setSalesTarget(d.monthlyRevenueTarget); setSalesTargetInput(d.monthlyRevenueTarget ? String(d.monthlyRevenueTarget) : ""); } })
      .catch(() => {});
    return () => { off = true; };
  }, [token, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  async function saveSalesTarget(clear = false) {
    const raw = salesTargetInput.replace(/[₹,\s]/g, "");
    const value = clear || raw === "" ? null : Number(raw);
    if (value !== null && !(Number.isInteger(value) && value >= 1 && value <= 100000000)) { showToast("✗ Enter the target in whole rupees, e.g. 150000", false); return; }
    setSalesTargetSaving(true);
    try {
      const r = await fetch(`${API}/api/admin/sales-target`, { method: "PUT", headers: authHeaders(), body: JSON.stringify({ monthlyRevenueTarget: value }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || `Save failed (${r.status})`);
      setSalesTarget(d.monthlyRevenueTarget); setSalesTargetInput(d.monthlyRevenueTarget ? String(d.monthlyRevenueTarget) : "");
      showToast(d.monthlyRevenueTarget ? `✓ Monthly target set to ₹${Number(d.monthlyRevenueTarget).toLocaleString("en-IN")}` : "✓ Monthly target removed");
    } catch (err) {
      showToast(`✗ Could not save the target: ${(err instanceof Error && err.message) || "network error"}`, false);
    } finally {
      setSalesTargetSaving(false);
    }
  }

  // Nudge signature (last lines of the Dashboard WhatsApp nudge): GET/PUT /api/admin/nudge-signature, default "Rohit".
  useEffect(() => {
    if (!token || tab !== "settings") return;
    let off = false;
    fetch(`${API}/api/admin/nudge-signature`, { headers: authHeaders() })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!off && d && typeof d.nudgeSignature === "string") { setNudgeSig(d.nudgeSignature); setNudgeSigInput(d.nudgeSignature); } })
      .catch(() => {});
    return () => { off = true; };
  }, [token, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  async function saveNudgeSig() {
    const value = nudgeSigInput.trim();
    if (!value || value.length > 40) { showToast("✗ Enter a signature of 1 to 40 characters", false); return; }
    setNudgeSigSaving(true);
    try {
      const r = await fetch(`${API}/api/admin/nudge-signature`, { method: "PUT", headers: authHeaders(), body: JSON.stringify({ nudgeSignature: value }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || `Save failed (${r.status})`);
      setNudgeSig(d.nudgeSignature); setNudgeSigInput(d.nudgeSignature);
      showToast(`✓ Nudge signature set to "${d.nudgeSignature}"`);
    } catch (err) {
      showToast(`✗ Could not save the signature: ${(err instanceof Error && err.message) || "network error"}`, false);
    } finally {
      setNudgeSigSaving(false);
    }
  }

  function saveSettings(newFarmPhotos: FarmPhoto[]) {
    localStorage.setItem("qf_farm_photos", JSON.stringify(newFarmPhotos));
    localStorage.setItem("qf_custom_categories", JSON.stringify(customCategories));
    localStorage.setItem("qf_settings_updated", Date.now().toString());
    showToast("✓ Settings saved and applied to store!");
  }

  function openFarmModal(photo?: FarmPhoto) {
    if (photo) { setEditingFarm(photo); setFarmForm({ title: photo.title, description: photo.description, imageUrl: photo.imageUrl }); }
    else { setEditingFarm(null); setFarmForm({ title: "", description: "", imageUrl: "" }); }
    setFarmUploadError(null);
    setShowFarmModal(true);
  }

  async function saveFarmPhoto() {
    if (!farmForm.imageUrl) { setFarmUploadError("Please upload or paste an image URL."); return; }
    const cleanUrl = farmForm.imageUrl.split("?")[0];
    const body = { title: farmForm.title, description: farmForm.description, imageUrl: cleanUrl };
    try {
      let updated: FarmPhoto[];
      if (editingFarm) {
        await fetch(`${API}/api/farms/${editingFarm.id}`, { method: "PUT", headers: authHeaders(), body: JSON.stringify(body) });
        updated = farmPhotos.map(p => p.id === editingFarm.id ? { ...p, ...body } : p);
      } else {
        const r = await fetch(`${API}/api/farms`, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
        if (!r.ok) throw new Error("Save failed");
        const created = await r.json();
        updated = [...farmPhotos, { id: created._id, ...body }];
      }
      setFarmPhotos(updated);
      localStorage.setItem("qf_farm_photos", JSON.stringify(updated));
      localStorage.setItem("qf_settings_updated", Date.now().toString());
      setShowFarmModal(false);
      showToast(editingFarm ? "✓ Farm photo updated!" : "✓ Farm photo added!");
    } catch {
      showToast("✗ Failed to save farm photo — is the backend running?", false);
    }
  }

  async function deleteFarmPhoto(id: string) {
    if (!confirm("Remove this farm photo?")) return;
    try {
      await fetch(`${API}/api/farms/${id}`, { method: "DELETE", headers: authHeaders() });
    } catch {}
    const updated = farmPhotos.filter(p => p.id !== id);
    setFarmPhotos(updated);
    localStorage.setItem("qf_farm_photos", JSON.stringify(updated));
    localStorage.setItem("qf_settings_updated", Date.now().toString());
  }

  async function uploadFarmImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFarmUploadError(null);
    const ext = (file.name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
    if (!ALLOWED_MIME.includes(file.type) || !ALLOWED_EXT.includes(ext)) { setFarmUploadError("Invalid file type. Use JPG, PNG, or WebP."); e.target.value = ""; return; }
    if (file.size > 10 * 1024 * 1024) { setFarmUploadError("File too large — max 10 MB."); e.target.value = ""; return; }
    setFarmUploading(true);
    const wasNew = !editingFarm;
    try {
      const fd = new FormData();
      fd.append("image", file);
      fd.append("title", farmForm.title);
      fd.append("description", farmForm.description);
      if (editingFarm?.id) fd.append("id", editingFarm.id);
      const r = await fetch(`/api/upload-farm`, {
        method:  "POST",
        headers: { Authorization: `Bearer ${token}` },
        body:    fd,
      });
      if (!r.ok) throw new Error(await uploadErrorMessage(r));
      const doc = await r.json();
      const saved: FarmPhoto = { id: doc._id, title: doc.title, description: doc.description, imageUrl: doc.imageUrl };
      setFarmForm(f => ({ ...f, imageUrl: doc.imageUrl }));
      if (wasNew) setEditingFarm(saved);
      setFarmPhotos(prev =>
        wasNew
          ? [...prev, saved]
          : prev.map(p => p.id === saved.id ? saved : p)
      );
      localStorage.setItem("qf_farm_photos", JSON.stringify(
        wasNew ? [...farmPhotos, saved] : farmPhotos.map(p => p.id === saved.id ? saved : p)
      ));
    } catch (err: any) { setFarmUploadError(err.message || "Upload failed"); }
    finally { setFarmUploading(false); e.target.value = ""; }
  }

  // ── Testimonial helpers ───────────────────────────────────────────────────
  function openTestiModal(t?: Testimonial) {
    setApprovingReview(null);
    if (t) { setEditingTesti(t); setTestiForm({ name: t.name, role: t.role, message: t.message, rating: t.rating, avatarUrl: t.avatarUrl, images: t.images || [], location: t.location, isActive: t.isActive, sortOrder: t.sortOrder }); }
    else { setEditingTesti(null); setTestiForm({ name: "", role: "", message: "", rating: 5, avatarUrl: "", images: [], location: "", isActive: true, sortOrder: 0 }); }
    setTestiUploadError(null);
    setShowTestiModal(true);
  }

  async function saveTestimonial() {
    if (!testiForm.name || !testiForm.message) { setTestiUploadError("Name and message are required."); return; }
    if (approvingReview) { // Reviews → Approve: the server makes the testimonial from the review
      try {
        const r = await fetch(`${API}/api/admin/reviews/${approvingReview.id}/approve`, { method: "POST", headers: authHeaders(), body: JSON.stringify(testiForm) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.message || `Save failed (${r.status})`);
        setTestimonials(prev => [...prev, { id: d._id, name: d.name, role: d.role, message: d.message, rating: d.rating, avatarUrl: d.avatarUrl, images: d.images || [], location: d.location, isActive: d.isActive, sortOrder: d.sortOrder, verified: true, orderNumber: d.orderNumber }]);
        setShowTestiModal(false); setApprovingReview(null);
        setReviewsReload(n => n + 1); loadReviewBadge();
        showToast(d.isActive ? "✓ Approved — now on the website" : "✓ Approved (inactive)");
      } catch (err) {
        showToast(`✗ Could not approve: ${(err instanceof Error && err.message) || "network error"}`, false);
      }
      return;
    }
    try {
      let updated: Testimonial[];
      if (editingTesti) {
        const r = await fetch(`${API}/api/testimonials/${editingTesti.id}`, { method: "PUT", headers: authHeaders(), body: JSON.stringify(testiForm) });
        if (!r.ok) throw new Error("Save failed");
        const saved = await r.json();
        updated = testimonials.map(t => t.id === editingTesti.id ? { ...t, id: saved._id, ...testiForm, message: saved.message, rating: saved.rating } : t); // verified ones keep the customer's words
      } else {
        const r = await fetch(`${API}/api/testimonials`, { method: "POST", headers: authHeaders(), body: JSON.stringify(testiForm) });
        if (!r.ok) throw new Error("Save failed");
        const created = await r.json();
        updated = [...testimonials, { id: created._id, ...testiForm }];
      }
      setTestimonials(updated);
      setShowTestiModal(false);
      showToast(editingTesti ? "✓ Testimonial updated!" : "✓ Testimonial added!");
    } catch {
      showToast("✗ Failed to save testimonial — is the backend running?", false);
    }
  }

  async function deleteTestimonial(id: string) {
    if (!confirm("Remove this testimonial?")) return;
    try { await fetch(`${API}/api/testimonials/${id}`, { method: "DELETE", headers: authHeaders() }); } catch {}
    setTestimonials(prev => prev.filter(t => t.id !== id));
  }

  async function uploadTestimonialAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setTestiUploadError(null);
    const ext = (file.name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
    if (!TESTI_ALLOWED_MIME.includes(file.type) || !TESTI_ALLOWED_EXT.includes(ext)) { setTestiUploadError("Invalid file type. Use JPG, PNG, or WebP."); e.target.value = ""; return; }
    if (file.size > 5 * 1024 * 1024) { setTestiUploadError("File too large — max 5 MB."); e.target.value = ""; return; }
    setTestiUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      fd.append("bucket", "testimonial-avatars");
      const r = await fetch(`/api/upload`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd });
      if (!r.ok) throw new Error(await uploadErrorMessage(r));
      const d = await r.json();
      setTestiForm(f => ({ ...f, avatarUrl: d.url }));
    } catch (err: any) { setTestiUploadError(err.message || "Upload failed"); }
    finally { setTestiUploading(false); e.target.value = ""; }
  }

  async function uploadTestiFoodPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;
    setTestiUploadError(null);
    const remaining = 4 - testiForm.images.length;
    const toUpload = files.slice(0, Math.max(0, remaining));
    if (toUpload.length < files.length) setTestiUploadError("Only up to 4 food photos are allowed — extra files were skipped.");
    for (const file of toUpload) {
      const ext = (file.name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
      if (!TESTI_ALLOWED_MIME.includes(file.type) || !TESTI_ALLOWED_EXT.includes(ext)) { setTestiUploadError("Invalid file type. Use JPG, PNG, or WebP."); continue; }
      if (file.size > 5 * 1024 * 1024) { setTestiUploadError("File too large — max 5 MB."); continue; }
      setTestiPhotosUploading(true);
      try {
        const fd = new FormData();
        fd.append("image", file);
        fd.append("bucket", "testimonial-photos");
        const r = await fetch(`/api/upload`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd });
        if (!r.ok) throw new Error(await uploadErrorMessage(r));
        const d = await r.json();
        setTestiForm(f => ({ ...f, images: [...f.images, { url: d.url, alt: "" }] }));
      } catch (err: any) {
        setTestiUploadError(err.message || "Upload failed");
      }
    }
    setTestiPhotosUploading(false);
    e.target.value = "";
  }

  function removeTestiFoodPhoto(index: number) {
    setTestiForm(f => ({ ...f, images: f.images.filter((_, i) => i !== index) }));
  }

  function moveTestiFoodPhoto(index: number, dir: -1 | 1) {
    setTestiForm(f => {
      const to = index + dir;
      if (to < 0 || to >= f.images.length) return f;
      const images = [...f.images];
      [images[index], images[to]] = [images[to], images[index]];
      return { ...f, images };
    });
  }

  function updateTestiFoodPhotoAlt(index: number, alt: string) {
    setTestiForm(f => ({ ...f, images: f.images.map((im, i) => i === index ? { ...im, alt } : im) }));
  }

  // ── Category helpers ──────────────────────────────────────────────────────
  function openCatModal(cat?: CustomCategory) {
    if (cat) { setEditingCat(cat); setCatForm({ label: cat.label, image: cat.image, color: cat.color, icon: cat.icon }); }
    else { setEditingCat(null); setCatForm({ label: "", image: "", color: CAT_COLOR_OPTIONS[0], icon: "🥦" }); }
    setEditingStaticKey(null);
    setCatUploadError(null);
    setShowCatModal(true);
  }

  function openStaticCatEdit(staticCat: typeof siteConfig.categories[0]) {
    const override = categoryOverrides[staticCat.key] || {};
    setEditingStaticKey(staticCat.key);
    setEditingCat(null);
    setCatForm({
      label: (override.label ?? staticCat.label),
      image: (override.image ?? staticCat.image),
      color: (override.color ?? staticCat.color),
      icon:  (override.icon  ?? staticCat.icon),
    });
    setCatUploadError(null);
    setShowCatModal(true);
  }

  async function saveCatEntry() {
    if (!catForm.label.trim()) { setCatUploadError("Category name is required."); return; }
    const cleanImageUrl = catForm.image.split("?")[0];

    if (editingStaticKey) {
      const updated = { ...categoryOverrides, [editingStaticKey]: { label: catForm.label, image: catForm.image, color: catForm.color, icon: catForm.icon } };
      setCategoryOverrides(updated);
      localStorage.setItem("qf_category_overrides", JSON.stringify(updated));
      localStorage.setItem("qf_settings_updated", Date.now().toString());
      setShowCatModal(false);
      showToast("✓ Default category updated!");
      try {
        await fetch(`${API}/api/categories`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ key: editingStaticKey, label: catForm.label, imageUrl: cleanImageUrl, color: catForm.color, icon: catForm.icon, isCustom: false }) });
      } catch {}
      return;
    }

    const key = editingCat ? editingCat.key : catForm.label.trim().toLowerCase().replace(/[^a-z0-9]/g, "-");
    let updated: CustomCategory[];
    if (editingCat) {
      updated = customCategories.map(c => c.id === editingCat.id ? { ...c, ...catForm, key } : c);
    } else {
      updated = [...customCategories, { id: `cat-${Date.now()}`, key, ...catForm }];
    }
    setCustomCategories(updated);
    localStorage.setItem("qf_custom_categories", JSON.stringify(updated));
    localStorage.setItem("qf_settings_updated", Date.now().toString());
    setShowCatModal(false);
    showToast(editingCat ? "✓ Category updated!" : "✓ Category added!");
    try {
      await fetch(`${API}/api/categories`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ key, label: catForm.label, imageUrl: cleanImageUrl, color: catForm.color, icon: catForm.icon, isCustom: true }) });
    } catch {}
  }

  async function deleteCat(id: string) {
    if (!confirm("Remove this category?")) return;
    const catToDelete = customCategories.find(c => c.id === id);
    const updated = customCategories.filter(c => c.id !== id);
    setCustomCategories(updated);
    localStorage.setItem("qf_custom_categories", JSON.stringify(updated));
    localStorage.setItem("qf_settings_updated", Date.now().toString());
    showToast("✓ Category removed.");
    if (catToDelete) {
      try {
        await fetch(`${API}/api/categories/key/${catToDelete.key}`, { method: "DELETE", headers: authHeaders() });
      } catch {}
    }
  }

  async function uploadCatImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatUploadError(null);
    const ext = (file.name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
    const allowed = [".jpg",".jpeg",".png",".webp"];
    if (!allowed.includes(ext)) { setCatUploadError("Use JPG, PNG, or WebP."); e.target.value = ""; return; }
    if (file.size > 10 * 1024 * 1024) { setCatUploadError("File too large — max 10 MB."); e.target.value = ""; return; }
    setCatUploading(true);
    try {
      const key = editingStaticKey
        || editingCat?.key
        || catForm.label.trim().toLowerCase().replace(/[^a-z0-9]/g, "-")
        || `cat-${Date.now()}`;
      const label  = catForm.label.trim() || "Untitled";
      const isCustom = !editingStaticKey;
      const fd = new FormData();
      fd.append("image", file);
      fd.append("key", key);
      fd.append("label", label);
      fd.append("color", catForm.color);
      fd.append("icon", catForm.icon);
      fd.append("isCustom", String(isCustom));
      const r = await fetch("/api/upload-category", {
        method:  "POST",
        headers: { Authorization: `Bearer ${token}` },
        body:    fd,
      });
      if (!r.ok) throw new Error(await uploadErrorMessage(r));
      const doc = await r.json();
      setCatForm(f => ({ ...f, image: doc.imageUrl }));
    } catch (err: any) { setCatUploadError(err.message || "Upload failed"); }
    finally { setCatUploading(false); e.target.value = ""; }
  }

  const navItems = [
    { id: "dashboard", icon: "📊", label: "Dashboard" },
    { id: "orders",    icon: "📦", label: "Orders"    },
    { id: "products",  icon: "🥬", label: "Products"  },
    { id: "users",     icon: "👥", label: "Users"     },
    { id: "reviews",   icon: "⭐", label: "Reviews"   },
    { id: "settings",  icon: "⚙️",  label: "Settings"  },
  ] as const;
  // testimonial popup for a customer review (approving, or editing a verified one): message + stars read-only
  const customerWords = !!approvingReview || !!editingTesti?.verified;
  // small count on the Reviews menu item: reviews to approve + private feedback not followed up
  const navBadge = (id: string) => id === "reviews" && reviewBadge > 0
    ? <span className="admin-nav-badge" aria-label={`${reviewBadge} waiting`}>{reviewBadge > 99 ? "99+" : reviewBadge}</span> : null;

  const filteredOrders = orders.filter(o => {
    const matchStatus = orderFilter === "all" || o.status === orderFilter;
    const matchSearch = !orderSearch || o.orderNumber?.toLowerCase().includes(orderSearch.toLowerCase()) ||
      o.guestName?.toLowerCase().includes(orderSearch.toLowerCase()) ||
      o.user?.name?.toLowerCase().includes(orderSearch.toLowerCase()) ||
      o.nameEnglish?.toLowerCase().includes(orderSearch.toLowerCase()); // English name (admin display)
    return matchStatus && matchSearch && matchesDelivery(o, deliveryFilter, deliveryCfg);
  });
  const deliveryOpts = deliveryNow === null ? null : deliveryFilterOptions(orders, deliveryCfg, new Date(deliveryNow), deliveryFilter);
  const totalOrderPages  = Math.ceil(filteredOrders.length / orderPageSize);
  const pagedOrders      = filteredOrders.slice(orderPage * orderPageSize, (orderPage + 1) * orderPageSize);

  const filteredUsers  = users.filter(u => matchesUser(u, userSearch));
  const totalUserPages = Math.ceil(filteredUsers.length / userPageSize);
  const pagedUsers     = filteredUsers.slice(userPage * userPageSize, (userPage + 1) * userPageSize);

  const filteredProducts = products.filter(p => !prodSearch || p.name?.toLowerCase().includes(prodSearch.toLowerCase()) || p.slug?.toLowerCase().includes(prodSearch.toLowerCase()) || p.category?.toLowerCase().includes(prodSearch.toLowerCase()));
  const totalProdPages = Math.ceil(filteredProducts.length / prodPageSize);
  const pagedProducts = filteredProducts.slice(prodPage * prodPageSize, (prodPage + 1) * prodPageSize);

  // ── Login screen ──────────────────────────────────────────────────────────
  if (!token) {
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg,#0a1f12,#1a4a2e)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ background: "#fff", borderRadius: "20px", padding: "2.5rem 2rem", width: "clamp(300px,90vw,380px)", boxShadow: "0 24px 60px rgba(0,0,0,0.3)" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <img src="/logo.webp" alt="QualiFresh" style={{ height: "80px", width: "auto", margin: "0 auto 10px", display: "block", objectFit: "contain" }} />
            <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1a3c2e", margin: "0 0 4px" }}>Admin Panel</h1>
            <p style={{ fontSize: "13px", color: "#9ca3af", margin: 0 }}>Sign in to manage your store</p>
          </div>
          {loginErr && <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "10px 12px", color: "#dc2626", fontSize: "13px", marginBottom: "12px" }}>{loginErr}</div>}
          <input type="email" placeholder="Admin email" value={loginEmail} onChange={e => setLE(e.target.value)} onKeyDown={e => e.key === "Enter" && doLogin()}
            style={{ ...inputStyle, marginBottom: "10px", background: "#fff", color: "#111827" }} />
          <div style={{ position: "relative", marginBottom: "16px" }}>
            <input type={showAdminPass ? "text" : "password"} placeholder="Password" value={loginPass} onChange={e => setLP(e.target.value)} onKeyDown={e => e.key === "Enter" && doLogin()}
              style={{ ...inputStyle, paddingRight: "40px", background: "#fff", color: "#111827" }} />
            <button type="button" onClick={() => setShowAdminPass(v => !v)} style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", fontSize: "16px", color: "#9ca3af", padding: 0 }}>{showAdminPass ? "🙈" : "👁"}</button>
          </div>
          <button onClick={doLogin} disabled={loading}
            style={{ width: "100%", padding: "13px", background: loading ? "#e5e7eb" : "#2d8a4e", color: loading ? "#9ca3af" : "#fff", border: "none", borderRadius: "10px", fontWeight: 700, fontSize: "15px", cursor: loading ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </div>
      </div>
    );
  }

  // ── Admin layout ──────────────────────────────────────────────────────────
  return (
    <div className="admin-wrap" style={{ display: "flex", minHeight: "100vh", background: "#f1f5f9" }}>
      <style>{`
        @keyframes spin{0%{transform:rotate(0)}100%{transform:rotate(360deg)}}
        .admin-wrap{flex-direction:row}
        .admin-sidebar{width:220px;flex-shrink:0;background:linear-gradient(180deg,#0a1f12 0%,#1a3c2e 100%);display:flex;flex-direction:column;padding:1.5rem 0}
        .admin-sidebar-logo{display:block}
        .admin-sidebar-nav{flex:1;padding:1rem 0.8rem}
        .admin-mobile-nav{display:none}
        .admin-nav-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;margin-left:auto;border-radius:9px;background:#ef4444;color:#fff;font-size:10.5px;font-weight:800;line-height:1;box-sizing:border-box}
        .admin-mobile-nav .admin-nav-badge{position:absolute;top:-6px;right:-12px;margin:0;min-width:16px;height:16px;font-size:9.5px;padding:0 4px}
        .admin-main{flex:1;min-width:0;overflow:auto;padding:2rem}
        .admin-section{scroll-margin-top:72px}
        .admin-list-table{display:block}
        .admin-list-cards{display:none;list-style:none;margin:0;padding:0;flex-direction:column;gap:10px}
        .admin-card{background:#fff;border-radius:14px;box-shadow:0 2px 12px rgba(0,0,0,.05);padding:14px;min-width:0}
        .qf-col-order{width:128px}.qf-col-cust{width:18%}.qf-col-total{width:84px}.qf-col-status{width:132px}.qf-col-del{width:80px}
        .qf-del-txt{display:none}
        .qf-meta-lbl{font-size:10.5px;font-weight:600;color:#9ca3af;margin-top:6px;white-space:nowrap}
        .qf-meta-val{font-size:12px;color:#6b7280;margin-top:1px;white-space:nowrap}
        .admin-list-table .qf-item-ea{display:none}
        @media(min-width:1280px){
          .qf-col-cust{width:22%}.qf-col-total{width:96px}.qf-col-status{width:150px}.qf-col-del{width:96px}
          .qf-del-txt{display:inline}
          .admin-list-table .qf-item-ea{display:inline}
        }
        @media(max-width:1023px){
          .admin-list-table{display:none}
          .admin-list-cards{display:flex}
        }
        .admin-table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
        .order-type-badge{display:inline-block;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:600;color:#fff;margin-top:4px}
        .order-type-badge.whatsapp{background-color:#25D366}
        .order-type-badge.email{background-color:#007bff}
        .order-type-badge.phone{background-color:#7c3aed}
        .order-added-tag{display:inline-block;margin:4px 0 0 6px;padding:1px 7px;border-radius:6px;font-size:11px;font-weight:600;color:#6b7280;background:#f3f4f6;border:1px solid #e5e7eb;white-space:nowrap}
        .admin-charts-row{display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1.5rem}
        .admin-recent-row{display:grid;grid-template-columns:1fr 1.6fr;gap:1rem}
        @media(max-width:768px){
          .admin-wrap{flex-direction:column}
          .admin-sidebar{display:none}
          .admin-mobile-nav{display:flex;background:linear-gradient(90deg,#0a1f12,#1a3c2e);overflow-x:auto;position:sticky;top:0;z-index:200;padding:0;border-bottom:1px solid rgba(255,255,255,0.1)}
          .admin-mobile-nav::-webkit-scrollbar{display:none}
          .admin-mobile-nav-btn{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 14px;background:none;border:none;cursor:pointer;font-size:11px;font-weight:600;white-space:nowrap;border-bottom:2px solid transparent;transition:all .15s;flex-shrink:0}
          .admin-main{padding:1rem}
          .admin-charts-row{grid-template-columns:1fr!important}
          .admin-recent-row{grid-template-columns:1fr!important}
          .admin-stat-cards{grid-template-columns:1fr!important}
        }
        @media(max-width:480px){
          .admin-mobile-nav-btn{padding:8px 10px;font-size:10px}
          .admin-main{padding:0.75rem}
          .admin-table-wrap table td:last-child{white-space:nowrap}
          .admin-prod-actions{display:flex!important;flex-wrap:wrap!important;gap:4px!important}
          .admin-prod-actions button{padding:4px 8px!important;font-size:11px!important}
          .admin-order-del{padding:4px 8px!important;font-size:11px!important}
          .admin-header-toolbar{flex-wrap:wrap!important}
        }
      `}</style>

      {/* Sidebar — desktop only */}
      <aside className="admin-sidebar">
        <div style={{ padding: "0 1.2rem 1.5rem", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <img src="/logo.webp" alt="QualiFresh" style={{ height: "38px", width: "auto", objectFit: "contain", borderRadius: "8px", background: "#fff", padding: "2px" }} />
            <div>
              <div style={{ color: "#d9f99d", fontWeight: 700, fontSize: "14px" }}>QualiFresh</div>
              <div style={{ color: "rgba(255,255,255,0.4)", fontSize: "10px" }}>Admin Panel</div>
            </div>
          </div>
        </div>
        <nav className="admin-sidebar-nav">
          {navItems.map(item => (
            <button key={item.id} onClick={() => setTab(item.id as AdminTab)}
              style={{ width: "100%", display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", borderRadius: "10px", border: "none", background: tab === item.id ? "rgba(163,230,53,0.15)" : "transparent", color: tab === item.id ? "#a3e635" : "rgba(255,255,255,0.6)", cursor: "pointer", fontSize: "13.5px", fontWeight: tab === item.id ? 700 : 400, marginBottom: "4px", textAlign: "left" }}>
              <span style={{ fontSize: "17px" }}>{item.icon}</span> {item.label}{navBadge(item.id)}
            </button>
          ))}
        </nav>
        <div style={{ padding: "1rem 0.8rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <button onClick={logout} style={{ width: "100%", padding: "9px 12px", background: "rgba(239,68,68,0.15)", color: "#fca5a5", border: "none", borderRadius: "8px", cursor: "pointer", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
            🚪 Logout
          </button>
        </div>
      </aside>

      {/* Mobile tab bar — mobile only */}
      <div className="admin-mobile-nav">
        {navItems.map(item => (
          <button key={item.id} className="admin-mobile-nav-btn"
            onClick={() => setTab(item.id as AdminTab)}
            style={{ color: tab === item.id ? "#a3e635" : "rgba(255,255,255,0.55)", borderBottomColor: tab === item.id ? "#a3e635" : "transparent" }}>
            <span style={{ fontSize: "18px", position: "relative" }}>{item.icon}{navBadge(item.id)}</span>
            {item.label}
          </button>
        ))}
        <button className="admin-mobile-nav-btn" onClick={logout} style={{ color: "#fca5a5", borderBottomColor: "transparent" }}>
          <span style={{ fontSize: "18px" }}>🚪</span>
          Logout
        </button>
      </div>

      {/* Main content */}
      <main className="admin-main">

        {/* ── DASHBOARD ── */}
        {tab === "dashboard" && (
          <SalesDashboard apiBase={API} token={token} onUnauthorized={logout}
            statusColors={STATUS_COLORS} statusLabels={STATUS_LABELS} onOpenSettings={() => setTab("settings")}
            onOpenOrder={openOrderFromDashboard} onNameSaved={() => { loadOrders(); loadUsers(); }} />
        )}

        {/* ── ORDERS ── */}
        {tab === "orders" && (
          <div ref={ordersTopRef} className="admin-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "10px" }}>
              <h1 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#111827", margin: 0 }}>Orders</h1>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <div style={{ position: "relative" }}>
                  <input value={orderSearch} onChange={e => { setOrderSearch(e.target.value); setOrderPage(0); }} placeholder="Search order / customer…"
                    style={{ padding: "8px " + (orderSearch ? "30px" : "12px") + " 8px 12px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13px", background: "#fff", color: "#111827" }} />
                  {orderSearch && <button onClick={() => setOrderSearch("")} style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", background: "#e5e7eb", border: "none", borderRadius: "50%", width: "18px", height: "18px", cursor: "pointer", fontSize: "9px", color: "#6b7280", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>✕</button>}
                </div>
                <select value={orderFilter} onChange={e => { setOrderFilter(e.target.value); setOrderPage(0); }}
                  style={{ padding: "8px 12px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13px" }}>
                  <option value="all">All Status</option>
                  {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select value={deliveryFilter} onChange={e => { setDeliveryFilter(e.target.value); setOrderPage(0); }} onFocus={() => setDeliveryNow(Date.now())}
                  aria-label="Filter by delivery date" translate="no" className="notranslate"
                  style={{ padding: "8px 12px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13px" }}>
                  <option value="all">All deliveries</option>
                  {deliveryOpts && deliveryOpts.upcoming.length > 0 && (
                    <optgroup label="Upcoming">{deliveryOpts.upcoming.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</optgroup>
                  )}
                  {deliveryOpts && deliveryOpts.past.length > 0 && (
                    <optgroup label="Past">{deliveryOpts.past.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</optgroup>
                  )}
                  {deliveryOpts && deliveryOpts.days.length > 0 && (
                    <optgroup label="By day">{deliveryOpts.days.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</optgroup>
                  )}
                </select>
                <button type="button" className="admin-new-order" onClick={openNewOrder} aria-label="Add order" title="Enter an order received by WhatsApp or phone" style={{ ...ADD_BTN_STYLE, alignSelf: "center" }}>
                  + Add Order
                </button>
              </div>
            </div>

            {/* Desktop (≥1024px): fixed-layout table that always fits its container */}
            <div className="admin-list-table" style={{ background: "#fff", borderRadius: "14px", boxShadow: "0 2px 12px rgba(0,0,0,.05)", overflow: "hidden" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", tableLayout: "fixed" }}>
                <colgroup>
                  <col className="qf-col-order" />
                  <col className="qf-col-cust" />
                  <col />
                  <col className="qf-col-total" />
                  <col className="qf-col-status" />
                  <col className="qf-col-del" />
                </colgroup>
                <thead>
                  <tr style={{ background: "#f8fafc" }}>
                    {["Order", "Customer", "Items", "Total", "Status", "Actions"].map((h, i) => (
                      <th key={i} style={{ padding: i === 5 ? "12px 4px" : i === 3 ? "12px 5px" : "12px 14px", textAlign: i === 5 ? "center" : "left", color: "#6b7280", fontWeight: 600, fontSize: "11.5px", textTransform: "uppercase", letterSpacing: "0.5px" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pagedOrders.length === 0 && (
                    <tr><td colSpan={6} style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>No orders found</td></tr>
                  )}
                  {pagedOrders.map(o => (
                    <tr key={o._id} style={{ borderTop: "1px solid #f1f5f9", verticalAlign: "top" }}>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontWeight: 700, color: "#2d8a4e", overflowWrap: "anywhere" }}>{o.orderNumber}</div>
                        {orderTime(o) && <div className="qf-meta-lbl">Ordered</div>}
                        {orderTime(o) && <div className="qf-meta-val notranslate" translate="no">{orderedDay(orderTime(o))}</div>}
                        {orderTime(o) && <div className="qf-meta-val">{orderedParts(orderTime(o)).date}</div>}
                        {orderTime(o) && <div className="qf-meta-val notranslate" translate="no">{orderedParts(orderTime(o)).time}</div>}
                      </td>
                      <td style={{ padding: "12px 14px", overflowWrap: "anywhere" }}>
                        <div className="customer-info">
                          <div style={{ fontWeight: 600, color: "#111827" }}><CustomerName name={o.guestName || o.user?.name || "Guest"} english={o.nameEnglish} /></div>
                          <div style={{ fontSize: "11px", color: "#9ca3af" }}>Phone: {o.guestPhone || o.user?.phone || ""}</div>
                          {o.deliveryAddress && (
                            <div style={{ fontSize: "11px", color: "#9ca3af" }}>Address: {o.deliveryAddress}{o.city ? `, ${o.city}` : ""}</div>
                          )}
                          <span className={`order-type-badge ${o.source === "whatsapp" ? "whatsapp" : o.source === "phone" ? "phone" : "email"}`}>
                            {o.source === "whatsapp" ? "WhatsApp" : o.source === "phone" ? "Phone" : "Email"}
                          </span>
                          {o.createdBy && <span className="order-added-tag">Added by admin</span>}
                        </div>
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <OrderItems items={o.items} products={productUnits} />
                      </td>
                      <td style={{ padding: "12px 5px" }}>{/* narrow column: side padding 5px so the two delivery lines fit at 12px */}
                        <div style={{ fontWeight: 700, color: "#111827" }}>₹{o.total}</div>
                        {deliveryParts(o).day && <div className="qf-meta-lbl"><span aria-hidden="true">🚚 </span>Delivery</div>}
                        {deliveryParts(o).day && <div className="qf-meta-val notranslate" translate="no">{deliveryParts(o).day}</div>}
                        {deliveryParts(o).date && <div className="qf-meta-val notranslate" translate="no">{deliveryParts(o).date}</div>}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <span style={{ display: "inline-block", background: STATUS_COLORS[o.status] + "20", color: STATUS_COLORS[o.status], fontSize: "11px", padding: "3px 9px", borderRadius: "6px", fontWeight: 700, marginBottom: "8px" }}>{STATUS_LABELS[o.status]}</span>
                        <select value={o.status} onChange={e => updateOrderStatus(o._id, e.target.value)} aria-label={`Update status of order ${o.orderNumber}`}
                          style={{ width: "100%", padding: "5px 8px", borderRadius: "6px", border: "1px solid #e5e7eb", fontSize: "12px", cursor: "pointer", background: "#fff", color: "#111827" }}>
                          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </td>
                      <td style={{ padding: "12px 10px" }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                        <AdminActionButton variant="edit" icon="✏️" label="Edit" compact className="admin-order-edit" onClick={e => openEditOrder(o, e)}
                          aria-label={`Edit order ${o.orderNumber}`} title="Edit order" />
                        <AdminActionButton variant="neutral" icon="📄" label="PDF" compact className="admin-order-pdf" onClick={e => openInvoice(o, e)} aria-label={`Invoice PDF for order ${o.orderNumber}`} title="Invoice PDF" />
                        <AdminActionButton variant="danger" icon="🗑" label="Delete" compact className="admin-order-del" onClick={() => deleteOrder(o._id, o.orderNumber)} aria-label={`Delete order ${o.orderNumber}`} title="Delete order" />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Tablet / mobile (<1024px): one card per order */}
            <ul className="admin-list-cards">
              {pagedOrders.length === 0 && <li className="admin-card" style={{ textAlign: "center", color: "#9ca3af", padding: "2.5rem 1rem" }}>No orders found</li>}
              {pagedOrders.map(o => {
                const count = Array.isArray(o.items) ? o.items.length : 0;
                const open  = expandedOrders.has(o._id);
                return (
                  <li key={o._id} className="admin-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: "#2d8a4e", fontSize: "14px", lineHeight: "18px", overflowWrap: "anywhere" }}>{o.orderNumber}</div>
                        {orderTime(o) && <div className="qf-meta-lbl">Ordered</div>}
                        {/* stacked like the desktop table: day / date / time */}
                        {orderTime(o) && <div className="qf-meta-val notranslate" translate="no">{orderedDay(orderTime(o))}</div>}
                        {orderTime(o) && <div className="qf-meta-val">{orderedParts(orderTime(o)).date}</div>}
                        {orderTime(o) && <div className="qf-meta-val notranslate" translate="no">{orderedParts(orderTime(o)).time}</div>}
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        {/* same line height as the order number, so the Ordered and Delivery blocks line up */}
                        <div style={{ fontWeight: 800, color: "#111827", fontSize: "16px", lineHeight: "18px", whiteSpace: "nowrap" }}>₹{o.total}</div>
                        {/* stacked like the desktop table: day / date (old orders: day only) */}
                        {deliveryParts(o).day && <div className="qf-meta-lbl"><span aria-hidden="true">🚚 </span>Delivery</div>}
                        {deliveryParts(o).day && <div className="qf-meta-val notranslate" translate="no">{deliveryParts(o).day}</div>}
                        {deliveryParts(o).date && <div className="qf-meta-val notranslate" translate="no">{deliveryParts(o).date}</div>}
                      </div>
                    </div>

                    <div style={{ marginTop: "10px", fontSize: "12.5px", overflowWrap: "anywhere" }}>
                      <div style={{ fontWeight: 600, color: "#111827" }}><CustomerName name={o.guestName || o.user?.name || "Guest"} english={o.nameEnglish} /></div>
                      <div style={{ color: "#6b7280" }}>{[o.guestPhone || o.user?.phone, o.city].filter(Boolean).join(" · ")}</div>
                      {o.deliveryAddress && <div style={{ color: "#9ca3af", fontSize: "11.5px", marginTop: "2px" }}>{o.deliveryAddress}</div>}
                      <span className={`order-type-badge ${o.source === "whatsapp" ? "whatsapp" : o.source === "phone" ? "phone" : "email"}`}>
                        {o.source === "whatsapp" ? "WhatsApp" : o.source === "phone" ? "Phone" : "Email"}
                      </span>
                      {o.createdBy && <span className="order-added-tag">Added by admin</span>}
                    </div>

                    {count > 0 && (
                      <div style={{ marginTop: "10px", borderTop: "1px solid #f1f5f9", paddingTop: "8px" }}>
                        <button type="button" onClick={() => toggleOrderItems(o._id)} aria-expanded={open} aria-controls={`order-items-${o._id}`}
                          style={{ background: "none", border: "none", padding: "4px 0", cursor: "pointer", color: "#374151", fontSize: "12.5px", fontWeight: 600, fontFamily: "inherit" }}>
                          {count} {count === 1 ? "item" : "items"} <span aria-hidden="true">{open ? "▴" : "▾"}</span>
                        </button>
                        {open && <div id={`order-items-${o._id}`} style={{ marginTop: "6px" }}><OrderItems items={o.items} products={productUnits} /></div>}
                      </div>
                    )}

                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", marginTop: "10px", fontSize: "12px", color: "#6b7280" }}>
                      <span style={{ background: STATUS_COLORS[o.status] + "20", color: STATUS_COLORS[o.status], fontSize: "11px", padding: "3px 9px", borderRadius: "6px", fontWeight: 700 }}>{STATUS_LABELS[o.status]}</span>
                    </div>

                    <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                      <select value={o.status} onChange={e => updateOrderStatus(o._id, e.target.value)} aria-label={`Update status of order ${o.orderNumber}`}
                        style={{ flex: 1, minWidth: 0, padding: "8px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13px", cursor: "pointer", background: "#fff", color: "#111827" }}>
                        {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </div>
                    <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                      <AdminActionButton variant="edit" icon="✏️" label="Edit" block onClick={e => openEditOrder(o, e)}
                        aria-label={`Edit order ${o.orderNumber}`} title="Edit order" />
                      <AdminActionButton variant="neutral" icon="📄" label="PDF" block onClick={e => openInvoice(o, e)} aria-label={`Invoice PDF for order ${o.orderNumber}`} />
                      <AdminActionButton variant="danger" icon="🗑" label="Delete" block onClick={() => deleteOrder(o._id, o.orderNumber)} aria-label={`Delete order ${o.orderNumber}`} />
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination page={orderPage} totalPages={totalOrderPages} totalItems={filteredOrders.length} pageSize={orderPageSize}
              onPageChange={setOrderPage} itemLabel="orders" scrollTargetRef={ordersTopRef}
              onPageSizeChange={n => { setOrderPage(p => pageForNewSize(p, orderPageSize, n)); setOrderPageSize(n); }} />
          </div>
        )}

        {/* ── PRODUCTS ── */}
        {tab === "products" && (
          <div ref={productsTopRef} className="admin-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "10px" }}>
              <h1 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#111827", margin: 0 }}>Products <span style={{ fontSize: "14px", color: "#9ca3af", fontWeight: 400 }}>({filteredProducts.length})</span></h1>
              <div className="admin-header-toolbar" style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <div style={{ position: "relative" }}>
                  <input value={prodSearch} onChange={e => { setProdSearch(e.target.value); setProdPage(0); }} placeholder="Search products…"
                    style={{ padding: "8px " + (prodSearch ? "30px" : "12px") + " 8px 12px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13px", background: "#fff", color: "#111827" }} />
                  {prodSearch && <button onClick={() => { setProdSearch(""); setProdPage(0); }} style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", background: "#e5e7eb", border: "none", borderRadius: "50%", width: "18px", height: "18px", cursor: "pointer", fontSize: "9px", color: "#6b7280", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>✕</button>}
                </div>
                <button onClick={loadProducts} disabled={prodLoading}
                  style={{ padding: "10px 14px", background: "#f0fdf4", color: "#16a34a", border: "1.5px solid #bbf7d0", borderRadius: "10px", fontWeight: 600, fontSize: "13px", cursor: prodLoading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: "5px", whiteSpace: "nowrap" }}>
                  {prodLoading ? "⏳" : "🔄"} Refresh
                </button>
                <button onClick={openAddProduct}
                  style={ADD_BTN_STYLE}>
                  + Add Product
                </button>
              </div>
            </div>

            {/* Error banner */}
            {prodError && (
              <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "10px", padding: "12px 16px", marginBottom: "1rem", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                <span style={{ fontSize: "13px", color: "#dc2626", fontWeight: 600 }}>⚠ {prodError}</span>
                <button onClick={loadProducts} style={{ padding: "6px 14px", background: "#dc2626", color: "#fff", border: "none", borderRadius: "7px", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>Retry</button>
              </div>
            )}

            {/* Loading / empty states — shared by table and cards */}
            {(prodLoading || pagedProducts.length === 0) && (
              <div style={{ background: "#fff", borderRadius: "14px", boxShadow: "0 2px 12px rgba(0,0,0,.05)", padding: "3rem 1rem", textAlign: "center" }}>
                {prodLoading ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", color: "#6b7280" }}>
                    <div style={{ fontSize: "28px", animation: "spin 1s linear infinite" }}>⏳</div>
                    <span style={{ fontSize: "13px" }}>Loading products…</span>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", color: "#9ca3af" }}>
                    <span style={{ fontSize: "36px" }}>🥬</span>
                    <span style={{ fontSize: "13px", fontWeight: 600, color: "#374151" }}>{prodSearch ? "No products match your search" : "No products yet"}</span>
                    {!prodSearch && <button onClick={openAddProduct} style={{ padding: "8px 18px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "8px", cursor: "pointer", fontSize: "13px", fontWeight: 700 }}>+ Add First Product</button>}
                  </div>
                )}
              </div>
            )}

            {!prodLoading && pagedProducts.length > 0 && (
              <>
                {/* Desktop (≥1024px) */}
                <div className="admin-list-table" style={{ background: "#fff", borderRadius: "14px", boxShadow: "0 2px 12px rgba(0,0,0,.05)", overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc" }}>
                        {["Image", "Name", "Category", "Price", "Stock", "Status", "Actions"].map(h => (
                          <th key={h} style={{ padding: "12px 14px", textAlign: "left", color: "#6b7280", fontWeight: 600, fontSize: "11.5px", textTransform: "uppercase" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pagedProducts.map(p => (
                        <tr key={p._id} style={{ borderTop: "1px solid #f1f5f9", opacity: p.isActive ? 1 : 0.55, background: p.isActive ? undefined : "#fffbeb" }}>
                          <td style={{ padding: "10px 14px" }}><ProductThumb key={imgKey + "-" + p._id} url={p.imageUrl} /></td>
                          <td style={{ padding: "10px 14px", overflowWrap: "anywhere" }}>
                            <div style={{ fontWeight: 600, color: "#111827" }}>{p.name}{showNewTag(p) && <NewMarker newUntil={p.newUntil} />}</div>
                            <div style={{ fontSize: "11px", color: "#9ca3af" }}>{p.slug}</div>
                          </td>
                          <td style={{ padding: "10px 14px", color: "#6b7280", textTransform: "capitalize", overflowWrap: "anywhere" }}>{p.category}</td>
                          <td style={{ padding: "10px 14px", fontWeight: 700, color: "#111827", whiteSpace: "nowrap" }}>₹{p.price}</td>
                          <td style={{ padding: "10px 14px" }}>
                            <span style={{ color: p.stock > 10 ? "#16a34a" : p.stock > 0 ? "#f59e0b" : "#ef4444", fontWeight: 700 }}>{p.stock}</span>
                          </td>
                          <td style={{ padding: "10px 14px" }}><ProductStatus active={p.isActive} /></td>
                          <td style={{ padding: "10px 14px" }}>
                            <div className="admin-prod-actions" style={{ display: "flex", gap: "8px" }}>
                              <AdminActionButton variant="edit" icon="✏️" label="Edit" onClick={() => openEditProduct(p)} />
                              <AdminActionButton variant="danger" icon="🗑" label="Delete" onClick={() => deleteProduct(p._id)} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Tablet / mobile (<1024px) */}
                <ul className="admin-list-cards">
                  {pagedProducts.map(p => (
                    <li key={p._id} className="admin-card" style={{ opacity: p.isActive ? 1 : 0.7, background: p.isActive ? "#fff" : "#fffbeb" }}>
                      <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                        <ProductThumb key={imgKey + "-" + p._id} url={p.imageUrl} />
                        <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                          <div style={{ fontWeight: 600, color: "#111827", fontSize: "13.5px" }}>{p.name}{showNewTag(p) && <NewMarker newUntil={p.newUntil} />}</div>
                          <div style={{ fontSize: "11px", color: "#9ca3af" }}>{p.slug}</div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", marginTop: "6px", fontSize: "12.5px", color: "#6b7280" }}>
                            <span style={{ textTransform: "capitalize" }}>{p.category}</span>
                            <strong style={{ color: "#111827" }}>₹{p.price}</strong>
                            <span>Stock <strong style={{ color: p.stock > 10 ? "#16a34a" : p.stock > 0 ? "#f59e0b" : "#ef4444" }}>{p.stock}</strong></span>
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginTop: "10px" }}>
                        <ProductStatus active={p.isActive} />
                        <div style={{ display: "flex", gap: "8px", width: "100%" }}>
                          <AdminActionButton variant="edit" icon="✏️" label="Edit" block onClick={() => openEditProduct(p)} />
                          <AdminActionButton variant="danger" icon="🗑" label="Delete" block onClick={() => deleteProduct(p._id)} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!prodLoading && (
              <Pagination page={prodPage} totalPages={totalProdPages} totalItems={filteredProducts.length} pageSize={prodPageSize}
                onPageChange={setProdPage} itemLabel="products" scrollTargetRef={productsTopRef}
                onPageSizeChange={n => { setProdPage(p => pageForNewSize(p, prodPageSize, n)); setProdPageSize(n); }} />
            )}
          </div>
        )}

        {/* ── USERS ── */}
        {tab === "users" && (
          <div ref={usersTopRef} className="admin-section">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem", flexWrap: "wrap", gap: "10px" }}>
              <h1 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#111827", margin: 0 }}>Customers <span style={{ fontSize: "14px", color: "#9ca3af", fontWeight: 400 }}>({filteredUsers.length})</span></h1>
              <div className="admin-header-toolbar" style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <div style={{ position: "relative" }}>
                  <input type="search" value={userSearch} onChange={e => { setUserSearch(e.target.value); setUserPage(0); }} placeholder="Search customers…"
                    aria-label="Search customers by name, English name, email or mobile" autoComplete="off" data-user-search
                    style={{ padding: "8px " + (userSearch ? "30px" : "12px") + " 8px 12px", borderRadius: "8px", border: "1.5px solid #e5e7eb", fontSize: "13px", background: "#fff", color: "#111827", width: "min(260px, 100%)", boxSizing: "border-box" }} />
                  {userSearch && <button onClick={() => { setUserSearch(""); setUserPage(0); }} aria-label="Clear search" style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", background: "#e5e7eb", border: "none", borderRadius: "50%", width: "18px", height: "18px", cursor: "pointer", fontSize: "9px", color: "#6b7280", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>✕</button>}
                </div>
                <button onClick={openAddUser} style={ADD_BTN_STYLE}>
                  + Add User
                </button>
              </div>
            </div>

            {pagedUsers.length === 0 && (
              <div style={{ background: "#fff", borderRadius: "14px", boxShadow: "0 2px 12px rgba(0,0,0,.05)", padding: "3rem 1rem", textAlign: "center", color: "#9ca3af", fontSize: "13px" }} data-users-empty>
                {userSearch ? "No customers match your search" : "No customers yet"}
              </div>
            )}

            {pagedUsers.length > 0 && (
              <>
                {/* Desktop (≥1024px) */}
                <div className="admin-list-table" style={{ background: "#fff", borderRadius: "14px", boxShadow: "0 2px 12px rgba(0,0,0,.05)", overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", tableLayout: "fixed" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc" }}>
                        {["Name", "Email", "Phone", "Registered", "Status", "Actions"].map((h, i) => (
                          <th key={h} style={{ padding: "12px 14px", textAlign: "left", color: "#6b7280", fontWeight: 600, fontSize: "11.5px", textTransform: "uppercase", width: ["26%", "26%", "14%", "12%", "10%", "12%"][i] }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pagedUsers.map(u => (
                        <tr key={u._id} style={{ borderTop: "1px solid #f1f5f9" }} data-user-row>
                          <td style={{ padding: "12px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                              <div style={{ width: "34px", height: "34px", borderRadius: "50%", background: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: "13px", color: "#2d8a4e", flexShrink: 0 }}>{u.name?.charAt(0)?.toUpperCase()}</div>
                              <span style={{ fontWeight: 600, color: "#111827", minWidth: 0, overflowWrap: "anywhere" }}><CustomerName name={u.name} english={u.nameEnglish} /></span>
                            </div>
                          </td>
                          <td style={{ padding: "12px 14px", color: "#374151", overflowWrap: "anywhere" }}>{u.email}</td>
                          <td style={{ padding: "12px 14px", color: "#374151", overflowWrap: "anywhere" }}>{u.phone}</td>
                          <td style={{ padding: "12px 14px", color: "#6b7280", fontSize: "12px" }}>{fmtDate(u.createdAt)}</td>
                          <td style={{ padding: "12px 14px" }}>
                            <span style={{ background: u.isActive ? "#f0fdf4" : "#fef2f2", color: u.isActive ? "#16a34a" : "#ef4444", fontSize: "11.5px", padding: "3px 9px", borderRadius: "6px", fontWeight: 600 }}>
                              {u.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td style={{ padding: "12px 14px" }}>
                            <div style={{ display: "flex", gap: "8px" }}>
                              <AdminActionButton variant="edit" icon="✏️" label="Edit" compactMid aria-label="Edit" title="Edit" onClick={() => openEditUser(u)} />
                              <AdminActionButton variant="danger" icon="🗑" label="Delete" compactMid aria-label="Delete" title="Delete" onClick={() => deleteUser(u._id)} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Tablet / mobile (<1024px) */}
                <ul className="admin-list-cards">
                  {pagedUsers.map(u => (
                    <li key={u._id} className="admin-card" data-user-card>
                      <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                        <div style={{ width: "34px", height: "34px", borderRadius: "50%", background: "#f0fdf4", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: "13px", color: "#2d8a4e", flexShrink: 0 }}>{u.name?.charAt(0)?.toUpperCase()}</div>
                        <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                          <div style={{ fontWeight: 600, color: "#111827", fontSize: "13.5px" }}><CustomerName name={u.name} english={u.nameEnglish} /></div>
                          <div style={{ fontSize: "12.5px", color: "#374151", marginTop: "2px" }}>{u.email}</div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", marginTop: "4px", fontSize: "12.5px", color: "#6b7280" }}>
                            {u.phone && <span>{u.phone}</span>}
                            <span>Registered {fmtDate(u.createdAt)}</span>
                          </div>
                        </div>
                        <span style={{ background: u.isActive ? "#f0fdf4" : "#fef2f2", color: u.isActive ? "#16a34a" : "#ef4444", fontSize: "11.5px", padding: "3px 9px", borderRadius: "6px", fontWeight: 600, flexShrink: 0 }}>
                          {u.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                        <AdminActionButton variant="edit" icon="✏️" label="Edit" block onClick={() => openEditUser(u)} aria-label={`Edit ${u.name || "customer"}`} />
                        <AdminActionButton variant="danger" icon="🗑" label="Delete" block onClick={() => deleteUser(u._id)} aria-label={`Delete ${u.name || "customer"}`} />
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Pagination page={userPage} totalPages={totalUserPages} totalItems={filteredUsers.length} pageSize={userPageSize}
              onPageChange={setUserPage} itemLabel="customers" scrollTargetRef={usersTopRef}
              onPageSizeChange={n => { setUserPage(p => pageForNewSize(p, userPageSize, n)); setUserPageSize(n); }} />
          </div>
        )}

        {/* ── REVIEWS (customer reviews) ── */}
        {tab === "reviews" && token && (
          <ReviewsTab apiBase={API} token={token} onUnauthorized={logout} testimonials={testimonials} reloadKey={reviewsReload}
            onApprove={openApproveReview} onCounts={setReviewBadge} toast={showToast}
            onEditTestimonial={id => { const t = testimonials.find(x => x.id === id); if (t) openTestiModal(t); }}
            onHideTestimonial={hideTestimonial} />
        )}

        {/* ── SETTINGS ── */}
        {tab === "settings" && (
          <div>
            <div style={{ marginBottom: "1.5rem" }}>
              <h1 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#111827", margin: "0 0 4px" }}>Store Settings</h1>
              <p style={{ color: "#6b7280", fontSize: "13px", margin: 0 }}>Control what users see on the storefront.</p>
            </div>

            {/* ── Cart Visibility Card ── */}
            <div style={{ background: "#fff", borderRadius: "16px", padding: "1.8rem", boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: "1.5rem", border: "1px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "1.5rem", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: "220px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                    <span style={{ fontSize: "22px" }}>🛒</span>
                    <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#111827" }}>Cart & Add to Cart Buttons</h2>
                  </div>
                  <p style={{ margin: 0, fontSize: "13px", color: "#6b7280", lineHeight: 1.7 }}>
                    When <strong>OFF</strong>, ordering is paused for all customers on every device: no Add to Cart, the cart is hidden and the server refuses new website and WhatsApp orders. Carts are kept. Admin + Add Order still works.
                  </p>
                  <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "12px", padding: "3px 10px", borderRadius: "20px", fontWeight: 700, background: cartEnabled ? "#f0fdf4" : "#fef2f2", color: cartEnabled ? "#16a34a" : "#ef4444" }}>
                      {cartEnabled ? "✓ Customers can order" : "✗ Ordering paused for all customers"}
                    </span>
                  </div>
                </div>

                {/* Toggle switch */}
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                  <button
                    onClick={toggleOrdering} disabled={orderingSaving}
                    style={{
                      width: "64px", height: "34px", borderRadius: "17px", border: "none", cursor: orderingSaving ? "wait" : "pointer",
                      background: cartEnabled ? "linear-gradient(135deg,#2d8a4e,#16a34a)" : "#d1d5db",
                      position: "relative", transition: "background 0.3s", boxShadow: cartEnabled ? "0 2px 12px rgba(45,138,78,0.4)" : "none",
                    }}
                    title={cartEnabled ? "Click to pause ordering for all customers" : "Click to let customers order again"}
                  >
                    <span style={{
                      position: "absolute", top: "3px", left: cartEnabled ? "33px" : "3px",
                      width: "28px", height: "28px", borderRadius: "50%", background: "#fff",
                      boxShadow: "0 1px 4px rgba(0,0,0,0.22)", transition: "left 0.25s cubic-bezier(.4,0,.2,1)",
                    }} />
                  </button>
                  <span style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600 }}>{cartEnabled ? "ON" : "OFF"}</span>
                </div>
              </div>
            </div>

            {/* ── Monthly Revenue Target Card ── */}
            <div className="qf-target-card" style={{ background: "#fff", borderRadius: "16px", padding: "1.8rem", boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: "1.5rem", border: "1px solid #f1f5f9" }}>
              <style>{`@media (pointer:coarse),(max-width:760px){.qf-target-card input{font-size:16px!important}}`}</style>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                <span style={{ fontSize: "22px" }}>🎯</span>
                <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#111827" }}>Monthly revenue target (₹)</h2>
              </div>
              <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#6b7280", lineHeight: 1.7 }}>
                Shown on the Dashboard as progress for the current month (all cities, India time): how much is done, days left and ₹ needed per day. Saved when you press Save.
              </p>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <input type="text" inputMode="numeric" placeholder="e.g. 150000" aria-label="Monthly revenue target in rupees"
                  value={salesTargetInput} onChange={e => setSalesTargetInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") saveSalesTarget(); }}
                  style={{ ...inputStyle, width: "180px", maxWidth: "100%" }} disabled={salesTarget === undefined || salesTargetSaving} />
                <button type="button" onClick={() => saveSalesTarget()} disabled={salesTarget === undefined || salesTargetSaving}
                  style={{ padding: "9px 18px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "9px", fontWeight: 700, fontSize: "13.5px", cursor: salesTargetSaving ? "wait" : "pointer" }}>
                  {salesTargetSaving ? "Saving…" : "Save"}
                </button>
                {!!salesTarget && (
                  <button type="button" onClick={() => saveSalesTarget(true)} disabled={salesTargetSaving}
                    style={{ padding: "9px 14px", background: "#fff", color: "#374151", border: "1.5px solid #e5e7eb", borderRadius: "9px", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}>
                    Remove target
                  </button>
                )}
              </div>
              <div style={{ marginTop: "8px", fontSize: "12px", color: "#6b7280" }}>
                {salesTarget === undefined ? "Loading…" : salesTarget ? `Current target: ₹${salesTarget.toLocaleString("en-IN")} per month` : "No target set"}
              </div>
            </div>

            {/* ── Nudge Signature Card ── */}
            <div className="qf-target-card" style={{ background: "#fff", borderRadius: "16px", padding: "1.8rem", boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: "1.5rem", border: "1px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                <span style={{ fontSize: "22px" }}>✍️</span>
                <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#111827" }}>Nudge signature</h2>
              </div>
              <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#6b7280", lineHeight: 1.7 }}>
                The name at the end of the Dashboard&apos;s WhatsApp Nudge message, above &quot;QualiFresh&quot;. Saved when you press Save.
              </p>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <input type="text" maxLength={40} placeholder="e.g. Rohit" aria-label="Nudge signature" autoComplete="off"
                  value={nudgeSigInput} onChange={e => setNudgeSigInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") saveNudgeSig(); }}
                  style={{ ...inputStyle, width: "220px", maxWidth: "100%" }} disabled={nudgeSig === undefined || nudgeSigSaving} />
                <button type="button" onClick={() => saveNudgeSig()} disabled={nudgeSig === undefined || nudgeSigSaving}
                  style={{ padding: "9px 18px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "9px", fontWeight: 700, fontSize: "13.5px", cursor: nudgeSigSaving ? "wait" : "pointer" }}>
                  {nudgeSigSaving ? "Saving…" : "Save"}
                </button>
              </div>
              <div style={{ marginTop: "8px", fontSize: "12px", color: "#6b7280" }}>
                {nudgeSig === undefined ? "Loading…" : `Current signature: ${nudgeSig}`}
              </div>
            </div>

            {/* ── Customer Reviews Switch Card ── */}
            <div data-reviews-setting style={{ background: "#fff", borderRadius: "16px", padding: "1.8rem", boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: "1.5rem", border: "1px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "1.5rem", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: "220px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                    <span style={{ fontSize: "22px" }}>⭐</span>
                    <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#111827" }}>Ask customers for reviews</h2>
                  </div>
                  <p style={{ margin: 0, fontSize: "13px", color: "#6b7280", lineHeight: 1.7 }}>
                    When <strong>ON</strong>, a customer who visits the website within 5 days of a Delivered order sees a small &quot;How was your order?&quot; card, once per order. When <strong>OFF</strong>, no card is shown. &quot;Rate this order&quot; in My Orders always works. Saved at once.
                  </p>
                  <div style={{ marginTop: "10px" }}>
                    <span style={{ fontSize: "12px", padding: "3px 10px", borderRadius: "20px", fontWeight: 700, background: askForReviews ? "#f0fdf4" : "#f3f4f6", color: askForReviews ? "#16a34a" : "#6b7280" }}>
                      {askForReviews === undefined ? "Loading…" : askForReviews ? "✓ Asking customers for reviews" : "Not asking customers"}
                    </span>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                  <button type="button" role="switch" aria-checked={!!askForReviews} aria-label="Ask customers for reviews"
                    onClick={toggleAskForReviews} disabled={askSaving || askForReviews === undefined}
                    style={{
                      width: "64px", height: "34px", borderRadius: "17px", border: "none", cursor: askSaving ? "wait" : "pointer",
                      background: askForReviews ? "linear-gradient(135deg,#2d8a4e,#16a34a)" : "#d1d5db",
                      position: "relative", transition: "background 0.3s", boxShadow: askForReviews ? "0 2px 12px rgba(45,138,78,0.4)" : "none",
                    }}>
                    <span style={{
                      position: "absolute", top: "3px", left: askForReviews ? "33px" : "3px",
                      width: "28px", height: "28px", borderRadius: "50%", background: "#fff",
                      boxShadow: "0 1px 4px rgba(0,0,0,0.22)", transition: "left 0.25s cubic-bezier(.4,0,.2,1)",
                    }} />
                  </button>
                  <span style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600 }}>{askForReviews ? "ON" : "OFF"}</span>
                </div>
              </div>
            </div>

            {/* ── Farm Photos Card ── */}
            <div style={{ background: "#fff", borderRadius: "16px", padding: "1.8rem", boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: "1.5rem", border: "1px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.2rem", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
                    <span style={{ fontSize: "22px" }}>🌾</span>
                    <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#111827" }}>Our Farms Section — Photos</h2>
                  </div>
                  <p style={{ margin: 0, fontSize: "13px", color: "#6b7280" }}>These photos appear in the "Our Farms" section on the homepage. Up to 6 recommended.</p>
                </div>
                <button onClick={() => openFarmModal()}
                  style={{ padding: "9px 18px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "9px", cursor: "pointer", fontSize: "13px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}>
                  + Add Photo
                </button>
              </div>

              {farmPhotos.length === 0 ? (
                <div style={{ textAlign: "center", padding: "2.5rem", color: "#9ca3af", border: "2px dashed #e5e7eb", borderRadius: "10px" }}>
                  <span style={{ fontSize: "32px" }}>📷</span>
                  <p style={{ margin: "8px 0 0", fontSize: "13px" }}>No farm photos yet. Click "+ Add Photo" to add one.</p>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: "12px" }}>
                  {farmPhotos.map(photo => (
                    <div key={photo.id} style={{ borderRadius: "12px", overflow: "hidden", border: "1.5px solid #e9ede4", background: "#f9fafb", position: "relative" }}>
                      <div style={{ height: "130px", overflow: "hidden", position: "relative" }}>
                        <img src={cldImg(photo.imageUrl, 400)} alt={photo.title} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg,rgba(0,0,0,0.55) 0%,transparent 50%)" }} />
                        <div style={{ position: "absolute", bottom: "8px", left: "10px", right: "10px" }}>
                          <div style={{ color: "#fff", fontSize: "12px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{photo.title || "Untitled"}</div>
                          {photo.description && <div style={{ color: "rgba(255,255,255,0.7)", fontSize: "10.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{photo.description}</div>}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "8px", padding: "8px 10px" }}>
                        <AdminActionButton variant="edit" icon="✏️" label="Edit" fill onClick={() => openFarmModal(photo)} />
                        <AdminActionButton variant="danger" icon="🗑" label="Delete" fill onClick={() => deleteFarmPhoto(photo.id)} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ── Custom Categories Card ── */}
            <div style={{ background: "#fff", borderRadius: "16px", padding: "1.8rem", boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: "1.5rem", border: "1px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.2rem", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
                    <span style={{ fontSize: "22px" }}>🗂️</span>
                    <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#111827" }}>Browse by Category</h2>
                  </div>
                  <p style={{ margin: 0, fontSize: "13px", color: "#6b7280" }}>Add custom categories. They appear on the homepage, product filters, and everywhere instantly.</p>
                </div>
                <button onClick={() => openCatModal()}
                  style={{ padding: "9px 18px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "9px", cursor: "pointer", fontSize: "13px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}>
                  + Add Category
                </button>
              </div>

              {/* Static categories (editable) */}
              <div style={{ marginBottom: "1.4rem" }}>
                <p style={{ fontSize: "11.5px", fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "10px" }}>Default Categories (from site config)</p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: "10px" }}>
                  {siteConfig.categories.map(c => {
                    const ov = categoryOverrides[c.key] || {};
                    const label = ov.label ?? c.label;
                    const color = ov.color ?? c.color;
                    const icon  = ov.icon  ?? c.icon;
                    const image = ov.image ?? c.image;
                    return (
                      <div key={c.key} style={{ borderRadius: "10px", overflow: "hidden", border: `2px solid ${color}22`, background: "#f9fafb" }}>
                        <div style={{ height: "80px", overflow: "hidden", position: "relative", background: image ? undefined : `${color}18` }}>
                          {image ? (
                            <img src={cldImg(image, 300)} alt={label} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          ) : (
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", fontSize: "32px" }}>{icon}</div>
                          )}
                          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg,rgba(0,0,0,0.4) 0%,transparent 55%)" }} />
                          <div style={{ position: "absolute", bottom: "6px", left: "8px", color: "#fff", fontSize: "12px", fontWeight: 700 }}>{icon} {label}</div>
                        </div>
                        <div style={{ padding: "6px 8px" }}>
                          <AdminActionButton variant="edit" icon="✏️" label="Edit" fill onClick={() => openStaticCatEdit(c)} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p style={{ fontSize: "11.5px", fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "8px" }}>Custom Categories</p>
              {customCategories.length === 0 ? (
                <div style={{ textAlign: "center", padding: "2rem", color: "#9ca3af", border: "2px dashed #e5e7eb", borderRadius: "10px" }}>
                  <span style={{ fontSize: "28px" }}>🗂️</span>
                  <p style={{ margin: "8px 0 0", fontSize: "13px" }}>No custom categories yet.</p>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))", gap: "12px" }}>
                  {customCategories.map(cat => (
                    <div key={cat.id} style={{ borderRadius: "12px", overflow: "hidden", border: `2px solid ${cat.color}22`, background: "#f9fafb", position: "relative" }}>
                      <div style={{ height: "110px", overflow: "hidden", position: "relative", background: cat.image ? undefined : `${cat.color}18` }}>
                        {cat.image ? (
                          <img src={cldImg(cat.image, 300)} alt={cat.label} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                        ) : (
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", fontSize: "40px" }}>{cat.icon}</div>
                        )}
                        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg,rgba(0,0,0,0.45) 0%,transparent 55%)" }} />
                        <div style={{ position: "absolute", bottom: "8px", left: "10px" }}>
                          <div style={{ color: "#fff", fontSize: "12.5px", fontWeight: 700 }}>{cat.icon} {cat.label}</div>
                        </div>
                        <div style={{ position: "absolute", top: "8px", right: "8px", width: "14px", height: "14px", borderRadius: "50%", background: cat.color, border: "2px solid #fff", boxShadow: "0 1px 4px rgba(0,0,0,.25)" }} />
                      </div>
                      <div style={{ display: "flex", gap: "8px", padding: "8px 10px" }}>
                        <AdminActionButton variant="edit" icon="✏️" label="Edit" fill onClick={() => openCatModal(cat)} />
                        <AdminActionButton variant="danger" icon="🗑" label="Delete" fill onClick={() => deleteCat(cat.id)} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ── Testimonials Card ── */}
            <div style={{ background: "#fff", borderRadius: "16px", padding: "1.8rem", boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: "1.5rem", border: "1px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.2rem", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
                    <span style={{ fontSize: "22px" }}>💬</span>
                    <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#111827" }}>Testimonials</h2>
                  </div>
                  <p style={{ margin: 0, fontSize: "13px", color: "#6b7280" }}>Shown on the homepage. Only active testimonials appear on the site.</p>
                </div>
                <button onClick={() => openTestiModal()}
                  style={{ padding: "9px 18px", background: "#2d8a4e", color: "#fff", border: "none", borderRadius: "9px", cursor: "pointer", fontSize: "13px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}>
                  + Add Testimonial
                </button>
              </div>

              {testimonials.length === 0 ? (
                <div style={{ textAlign: "center", padding: "2.5rem", color: "#9ca3af", border: "2px dashed #e5e7eb", borderRadius: "10px" }}>
                  <span style={{ fontSize: "32px" }}>💬</span>
                  <p style={{ margin: "8px 0 0", fontSize: "13px" }}>No testimonials yet. Click "+ Add Testimonial" to add one.</p>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: "12px" }}>
                  {testimonials.map(t => (
                    <div key={t.id} style={{ borderRadius: "12px", border: "1.5px solid #e9ede4", background: "#f9fafb", padding: "12px", opacity: t.isActive ? 1 : 0.5 }}>
                      <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "8px" }}>
                        {t.avatarUrl ? (
                          <img src={cldImg(t.avatarUrl, 80, 80)} alt={t.name} loading="lazy" style={{ width: "36px", height: "36px", borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
                            onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                        ) : (
                          <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: "#dbeafe", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: "#1d4ed8" }}>{(t.name || "?")[0]}</div>
                        )}
                        {t.images && t.images.length > 0 && (
                          <div style={{ position: "relative", width: "36px", height: "36px", borderRadius: "8px", overflow: "hidden", flexShrink: 0 }}>
                            <img src={cldImg(t.images[0].url, 150)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                            {t.images.length > 1 && (
                              <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: "10px", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>+{t.images.length - 1}</div>
                            )}
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.name}</div>
                          <div style={{ fontSize: "11px", color: "#9ca3af" }}>{t.role}{!t.isActive && " · Inactive"}</div>
                        </div>
                      </div>
                      <p style={{ fontSize: "12px", color: "#4b5563", marginBottom: "8px", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const }}>{t.message}</p>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <AdminActionButton variant="edit" icon="✏️" label="Edit" fill onClick={() => openTestiModal(t)} />
                        <AdminActionButton variant="danger" icon="🗑" label="Delete" fill onClick={() => deleteTestimonial(t.id)} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Save button */}
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button onClick={() => saveSettings(farmPhotos)}
                style={{ padding: "13px 36px", background: "linear-gradient(135deg,#2d8a4e,#16a34a)", color: "#fff", border: "none", borderRadius: "11px", fontWeight: 800, fontSize: "14.5px", cursor: "pointer", boxShadow: "0 4px 16px rgba(45,138,78,0.35)", display: "flex", alignItems: "center", gap: "8px" }}>
                💾 Save Settings
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ── Product Add/Edit Modal ── */}
      {showProdModal && (
        <AdminDialog title={editProd ? "Edit Product" : "Add Product"} onClose={() => setShowProdModal(false)} watch={prodForm} busy={savingProd}
          footer={requestClose => (
            <div className="adm-actions">
              <button type="button" className="adm-btn" onClick={requestClose}>Cancel</button>
              <button type="button" className="adm-btn primary" onClick={saveProd} disabled={uploading || savingProd || !prodForm.quantityLabel || !prodForm.quantityLabel.trim() || !!slugTakenBy}>
                {savingProd ? "Saving…" : (editProd ? "Save Changes" : "Add Product")}
              </button>
            </div>
          )}>

          {/* Image upload */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "8px" }}>Product Image</label>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
              {prodForm.imageUrl && (
                <img src={cldImg(prodForm.imageUrl, 150)} alt=""
                  style={{ width: "70px", height: "70px", objectFit: "cover", borderRadius: "10px", border: "2px solid #e5e7eb", flexShrink: 0 }}
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} onChange={handleImageUpload} style={{ display: "none" }} />
                <button onClick={() => { setUploadError(null); fileRef.current?.click(); }} disabled={uploading}
                  style={{ padding: "9px 16px", background: "#f0fdf4", color: "#2d8a4e", border: "2px dashed #86efac", borderRadius: "8px", cursor: uploading ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: 600 }}>
                  {uploading ? "⏳ Uploading…" : "📁 Upload Image"}
                </button>

                {/* Inline validation error */}
                {uploadError && (
                  <div style={{ marginTop: "6px", padding: "7px 10px", background: "#fef2f2", borderRadius: "6px", border: "1px solid #fecaca" }}>
                    <p style={{ margin: 0, fontSize: "11.5px", color: "#dc2626" }}>⚠ {uploadError}</p>
                  </div>
                )}



                {prodForm.imageUrl && (
                  <div style={{ marginTop: "6px" }}>
                    <input value={prodForm.imageUrl} onChange={e => setProdForm((f: any) => ({ ...f, imageUrl: e.target.value }))} placeholder="Or paste image URL" style={{ ...inputStyle, fontSize: "12px" }} />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 12px" }}>
            <Field label="Product Name" required><input value={prodForm.name || ""} onChange={e => onProdNameChange(e.target.value)} style={inputStyle} autoComplete="off" data-prod-name /></Field>
            <Field label="Slug (URL key)" required>
              <input value={prodForm.slug || ""} onChange={e => onProdSlugChange(e.target.value)} onBlur={onProdSlugBlur} style={{ ...inputStyle, ...(slugTakenBy ? { borderColor: "#ef4444" } : {}) }}
                autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={!!slugTakenBy} aria-describedby="prod-slug-msg" data-prod-slug />
              <div id="prod-slug-msg" aria-live="polite">
                {slugTakenBy
                  ? <div style={{ fontSize: "11.5px", color: "#dc2626", marginTop: "4px" }} data-slug-taken>Already used by “{slugTakenBy.name}”. Change the slug to save.</div>
                  : !editProd && !slugTouched && <div style={{ fontSize: "11.5px", color: "#9ca3af", marginTop: "4px" }}>Filled from the name; you can edit it.</div>}
              </div>
            </Field>
            <Field label="Category" required>
              <select value={prodForm.category || "other"} onChange={e => setProdForm((f: any) => ({ ...f, category: e.target.value }))} style={inputStyle}>
                {[...siteConfig.categories, ...customCategories.map(c => ({ key: c.key, label: c.label }))].map(c => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Unit">
              <select value={prodForm.unit || "gm"} onChange={e => setProdForm((f: any) => ({ ...f, unit: e.target.value }))} style={inputStyle}>
                {["gm","kg","ml","bunch","pkt","punnet","pc","pt"].map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </Field>
            <Field label="Price (₹)" required><input type="number" value={prodForm.price || ""} onChange={e => setProdForm((f: any) => ({ ...f, price: e.target.value }))} style={inputStyle} /></Field>
            <Field label="Price Unit">
              <select value={prodForm.priceUnit || "per_unit"} onChange={e => setProdForm((f: any) => ({ ...f, priceUnit: e.target.value }))} style={inputStyle}>
                <option value="per_unit">Per Unit</option>
                <option value="per_kg">Per KG</option>
              </select>
            </Field>
            <Field label="Stock" required><input type="number" value={prodForm.stock || ""} onChange={e => setProdForm((f: any) => ({ ...f, stock: e.target.value }))} style={inputStyle} /></Field>
            <Field label="Quantity Label" required><input value={prodForm.quantityLabel || ""} onChange={e => setProdForm((f: any) => ({ ...f, quantityLabel: e.target.value }))} placeholder="e.g. 250gm" style={inputStyle} /></Field>
          </div>
          <Field label="Description">
            <textarea value={prodForm.description || ""} onChange={e => setProdForm((f: any) => ({ ...f, description: e.target.value }))} rows={2} style={{ ...inputStyle, resize: "vertical" }} />
          </Field>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", marginBottom: "16px" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
              <input type="checkbox" checked={prodForm.isImported || false} onChange={e => setProdForm((f: any) => ({ ...f, isImported: e.target.checked }))} /> Imported
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
              <input type="checkbox" checked={prodForm.isActive !== false} onChange={e => setProdForm((f: any) => ({ ...f, isActive: e.target.checked }))} /> Active
            </label>
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 8px", fontSize: "13px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                <input type="checkbox" data-new-tag-box checked={!!prodForm.showNewTag} onChange={e => setProdForm((f: typeof prodForm) => ({ ...f, showNewTag: e.target.checked }))} /> Show NEW tag
              </label>
              {prodForm.showNewTag && (
                <span data-new-until translate="no" style={{ fontSize: "12px", color: "#6b7280" }}>
                  NEW until {newUntilText(editProd && newTagOn(editProd) ? editProd.newUntil : newUntilPreview())}
                  {Number(prodForm.stock) === 0 && prodForm.stock !== "" && <span style={{ color: "#b45309" }}> (hidden while out of stock)</span>}
                </span>
              )}
            </div>
          </div>
        </AdminDialog>
      )}

      {/* ── Farm Photo Modal ── */}
      {showFarmModal && (
        <AdminDialog title={editingFarm ? "Edit Farm Photo" : "Add Farm Photo"} onClose={() => setShowFarmModal(false)} watch={farmForm}
          footer={requestClose => (
            <div className="adm-actions">
              <button type="button" className="adm-btn" onClick={requestClose}>Cancel</button>
              <button type="button" className="adm-btn primary" onClick={saveFarmPhoto} disabled={!farmForm.imageUrl || farmUploading}>
                {editingFarm ? "Save Changes" : "Add Photo"}
              </button>
            </div>
          )}>

          {/* Photo preview */}
          {farmForm.imageUrl && (
            <div style={{ height: "160px", borderRadius: "10px", overflow: "hidden", marginBottom: "14px", background: "#f1f5f9" }}>
              <img src={cldImg(farmForm.imageUrl, 300)} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }}
                onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
            </div>
          )}

          {/* Image upload */}
          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "6px" }}>Photo</label>
            <div style={{ display: "flex", gap: "8px", alignItems: "flex-start", flexWrap: "wrap" }}>
              <input ref={farmFileRef} type="file" accept={IMAGE_ACCEPT} onChange={uploadFarmImage} style={{ display: "none" }} />
              <button onClick={() => { setFarmUploadError(null); farmFileRef.current?.click(); }} disabled={farmUploading}
                style={{ padding: "8px 14px", background: "#f0fdf4", color: "#2d8a4e", border: "2px dashed #86efac", borderRadius: "8px", cursor: farmUploading ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: 600 }}>
                {farmUploading ? "⏳ Uploading…" : "📁 Upload Photo"}
              </button>
              <span style={{ fontSize: "12px", color: "#9ca3af", alignSelf: "center" }}>or</span>
              <input value={farmForm.imageUrl} onChange={e => setFarmForm(f => ({ ...f, imageUrl: e.target.value }))} placeholder="Paste image URL…"
                style={{ ...inputStyle, flex: 1, minWidth: "160px" }} />
            </div>
            {farmUploadError && <p style={{ margin: "6px 0 0", fontSize: "11.5px", color: "#dc2626" }}>⚠ {farmUploadError}</p>}
          </div>

          <div style={{ marginBottom: "10px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Title</label>
            <input value={farmForm.title} onChange={e => setFarmForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Our Main Farm" style={inputStyle} />
          </div>
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Caption <span style={{ color: "#9ca3af", fontWeight: 400 }}>(optional)</span></label>
            <input value={farmForm.description} onChange={e => setFarmForm(f => ({ ...f, description: e.target.value }))} placeholder="e.g. Sun-drenched fields in Pune" style={inputStyle} />
          </div>

        </AdminDialog>
      )}

      {/* ── Testimonial Modal ── */}
      {showTestiModal && (
        <AdminDialog title={approvingReview ? "Approve review" : editingTesti ? "Edit Testimonial" : "Add Testimonial"}
          subtitle={approvingReview ? <span style={{ color: "#2d8a4e", fontWeight: 700 }}>✓ Verified order · {approvingReview.orderNumber}</span>
            : editingTesti?.verified ? <span style={{ color: "#2d8a4e", fontWeight: 700 }}>✓ Verified order{editingTesti.orderNumber ? ` · ${editingTesti.orderNumber}` : ""}</span> : undefined}
          onClose={() => { setShowTestiModal(false); setApprovingReview(null); }} watch={testiForm}
          footer={requestClose => (
            <div className="adm-actions">
              <button type="button" className="adm-btn" onClick={requestClose}>Cancel</button>
              <button type="button" className="adm-btn primary" onClick={saveTestimonial} disabled={!testiForm.name || !testiForm.message}>
                {approvingReview ? "Approve & save" : editingTesti ? "Save Changes" : "Add Testimonial"}
              </button>
            </div>
          )}>

          {/* Avatar preview */}
          {testiForm.avatarUrl && (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
              <div style={{ width: "72px", height: "72px", borderRadius: "50%", overflow: "hidden", background: "#f1f5f9", flexShrink: 0 }}>
                <img src={cldImg(testiForm.avatarUrl, 150)} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
              </div>
              <button onClick={() => setTestiForm(f => ({ ...f, avatarUrl: "" }))}
                style={{ padding: "6px 12px", background: "#fef2f2", color: "#ef4444", border: "none", borderRadius: "8px", cursor: "pointer", fontSize: "12px", fontWeight: 600 }}>
                Remove Photo
              </button>
            </div>
          )}

          {/* Avatar upload */}
          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "6px" }}>Customer Photo <span style={{ color: "#9ca3af", fontWeight: 400 }}>(optional — JPG, PNG or WebP, max 5MB)</span></label>
            <div style={{ display: "flex", gap: "8px", alignItems: "flex-start", flexWrap: "wrap" }}>
              <input ref={testiFileRef} type="file" accept={IMAGE_ACCEPT} onChange={uploadTestimonialAvatar} style={{ display: "none" }} />
              <button onClick={() => { setTestiUploadError(null); testiFileRef.current?.click(); }} disabled={testiUploading}
                style={{ padding: "8px 14px", background: "#f0fdf4", color: "#2d8a4e", border: "2px dashed #86efac", borderRadius: "8px", cursor: testiUploading ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: 600 }}>
                {testiUploading ? "⏳ Uploading…" : testiForm.avatarUrl ? "📁 Replace Photo" : "📁 Upload Photo"}
              </button>
              <span style={{ fontSize: "12px", color: "#9ca3af", alignSelf: "center" }}>or</span>
              <input value={testiForm.avatarUrl} onChange={e => setTestiForm(f => ({ ...f, avatarUrl: e.target.value }))} placeholder="Paste image URL…"
                style={{ ...inputStyle, flex: 1, minWidth: "160px" }} />
            </div>
            {testiUploadError && <p style={{ margin: "6px 0 0", fontSize: "11.5px", color: "#dc2626" }}>⚠ {testiUploadError}</p>}
          </div>

          {/* Food photos */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "6px" }}>Food photos shared by customer <span style={{ color: "#9ca3af", fontWeight: 400 }}>(optional, up to 4)</span></label>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {testiForm.images.map((im, i) => (
                <div key={i} style={{ width: "88px" }}>
                  <div style={{ width: "88px", height: "88px", borderRadius: "8px", overflow: "hidden", background: "#f1f5f9", position: "relative" }}>
                    <img src={cldImg(im.url, 300)} alt={im.alt || "Food photo"} style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                    <button onClick={() => removeTestiFoodPhoto(i)} title="Remove"
                      style={{ position: "absolute", top: "3px", right: "3px", width: "20px", height: "20px", borderRadius: "50%", background: "rgba(0,0,0,0.6)", color: "#fff", border: "none", cursor: "pointer", fontSize: "12px", lineHeight: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>✕</button>
                  </div>
                  <div style={{ display: "flex", gap: "3px", marginTop: "3px" }}>
                    <button onClick={() => moveTestiFoodPhoto(i, -1)} disabled={i === 0} title="Move left"
                      style={{ flex: 1, padding: "2px", fontSize: "11px", background: "#f3f4f6", border: "none", borderRadius: "4px", cursor: i === 0 ? "not-allowed" : "pointer", opacity: i === 0 ? 0.4 : 1 }}>◀</button>
                    <button onClick={() => moveTestiFoodPhoto(i, 1)} disabled={i === testiForm.images.length - 1} title="Move right"
                      style={{ flex: 1, padding: "2px", fontSize: "11px", background: "#f3f4f6", border: "none", borderRadius: "4px", cursor: i === testiForm.images.length - 1 ? "not-allowed" : "pointer", opacity: i === testiForm.images.length - 1 ? 0.4 : 1 }}>▶</button>
                  </div>
                  <input value={im.alt} onChange={e => updateTestiFoodPhotoAlt(i, e.target.value)} placeholder="Alt text…"
                    style={{ width: "100%", marginTop: "3px", padding: "4px 6px", fontSize: "10.5px", borderRadius: "5px", border: "1.5px solid #e5e7eb", boxSizing: "border-box" }} />
                </div>
              ))}
              {testiForm.images.length < 4 && (
                <div>
                  <input ref={testiPhotosFileRef} type="file" multiple accept={IMAGE_ACCEPT} onChange={uploadTestiFoodPhotos} style={{ display: "none" }} />
                  <button onClick={() => { setTestiUploadError(null); testiPhotosFileRef.current?.click(); }} disabled={testiPhotosUploading}
                    style={{ width: "88px", height: "88px", background: "#f0fdf4", color: "#2d8a4e", border: "2px dashed #86efac", borderRadius: "8px", cursor: testiPhotosUploading ? "not-allowed" : "pointer", fontSize: "12px", fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
                    {testiPhotosUploading ? "⏳" : "+ Add Photo"}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", marginBottom: "10px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Name</label>
              <input value={testiForm.name} onChange={e => setTestiForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Priya Sharma" style={inputStyle} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Role <span style={{ color: "#9ca3af", fontWeight: 400 }}>(optional)</span></label>
              <input value={testiForm.role} onChange={e => setTestiForm(f => ({ ...f, role: e.target.value }))} placeholder="e.g. Home Chef" style={inputStyle} />
            </div>
          </div>

          <div style={{ marginBottom: "10px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Location <span style={{ color: "#9ca3af", fontWeight: 400 }}>(optional)</span></label>
            <input value={testiForm.location} onChange={e => setTestiForm(f => ({ ...f, location: e.target.value }))} placeholder="e.g. Pune" style={inputStyle} />
          </div>

          <div style={{ marginBottom: "10px" }}>
            {customerWords ? (<>
              <label htmlFor="testi-msg" style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Message <span style={{ color: "#9ca3af", fontWeight: 400 }}>(the customer&apos;s own words, can&apos;t be changed)</span></label>
              <textarea id="testi-msg" value={testiForm.message} readOnly rows={5}
                style={{ ...inputStyle, resize: "vertical" as const, fontFamily: "inherit", background: "#f9fafb", color: "#374151" }} />
            </>) : (<>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Message <span style={{ color: "#9ca3af", fontWeight: 400 }}>({testiForm.message.length}/220 · 15–30 words works best)</span></label>
            <textarea value={testiForm.message} onChange={e => setTestiForm(f => ({ ...f, message: e.target.value.slice(0, 220) }))}
              placeholder="What did the customer say?" rows={3}
              style={{ ...inputStyle, resize: "vertical" as const, fontFamily: "inherit" }} />
            </>)}
          </div>

          <div style={{ display: "flex", gap: "10px", marginBottom: "16px", alignItems: "flex-end" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Rating</label>
              <select value={testiForm.rating} onChange={e => setTestiForm(f => ({ ...f, rating: Number(e.target.value) }))} disabled={customerWords}
                title={customerWords ? "The customer's own rating" : undefined} style={customerWords ? { ...inputStyle, background: "#f9fafb" } : inputStyle}>
                {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{"★".repeat(n)}{"☆".repeat(5 - n)}</option>)}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Sort Order</label>
              <input type="number" value={testiForm.sortOrder} onChange={e => setTestiForm(f => ({ ...f, sortOrder: Number(e.target.value) }))} style={inputStyle} />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: 600, color: "#374151", padding: "10px 0" }}>
              <input type="checkbox" checked={testiForm.isActive} onChange={e => setTestiForm(f => ({ ...f, isActive: e.target.checked }))} />
              Active
            </label>
          </div>

        </AdminDialog>
      )}

      {/* ── Category Modal ── */}
      {showCatModal && (
        <AdminDialog title={editingStaticKey ? "Edit Default Category" : editingCat ? "Edit Category" : "Add Category"} onClose={() => setShowCatModal(false)} watch={catForm}
          footer={requestClose => (
            <div className="adm-actions">
              <button type="button" className="adm-btn" onClick={requestClose}>Cancel</button>
              <button type="button" className="adm-btn primary" onClick={saveCatEntry} disabled={catUploading}>
                {editingStaticKey || editingCat ? "Save Changes" : "Add Category"}
              </button>
            </div>
          )}>

          {/* Image upload */}
          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "6px" }}>Category Image <span style={{ color: "#9ca3af", fontWeight: 400 }}>(saved to /public/category)</span></label>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", flexWrap: "wrap" }}>
              {catForm.image && (
                <img src={cldImg(catForm.image, 150)} alt="Preview" style={{ width: "80px", height: "80px", objectFit: "cover", borderRadius: "10px", border: "2px solid #e5e7eb", flexShrink: 0 }}
                  onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <input ref={catFileRef} type="file" accept={IMAGE_ACCEPT} onChange={uploadCatImage} style={{ display: "none" }} />
                <button onClick={() => { setCatUploadError(null); catFileRef.current?.click(); }} disabled={catUploading}
                  style={{ padding: "9px 16px", background: "#f0fdf4", color: "#2d8a4e", border: "2px dashed #86efac", borderRadius: "8px", cursor: catUploading ? "not-allowed" : "pointer", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                  {catUploading ? "⏳ Uploading…" : "📁 Upload Image"}
                </button>
                <input value={catForm.image} onChange={e => setCatForm(f => ({ ...f, image: e.target.value }))} placeholder="Or paste image URL"
                  style={{ ...inputStyle, fontSize: "12px", marginTop: "6px" }} />
                {catUploadError && <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#dc2626" }}>⚠ {catUploadError}</p>}
              </div>
            </div>
          </div>

          <div style={{ marginBottom: "12px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Category Name *</label>
            <input value={catForm.label} onChange={e => setCatForm(f => ({ ...f, label: e.target.value }))} placeholder="e.g. Exotic Fruits" style={inputStyle} />
          </div>

          <div style={{ marginBottom: "12px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>Icon (emoji)</label>
            <input value={catForm.icon} onChange={e => setCatForm(f => ({ ...f, icon: e.target.value }))} placeholder="🥦" style={{ ...inputStyle, width: "80px" }} maxLength={4} />
          </div>

          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "8px" }}>Accent Color</label>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {CAT_COLOR_OPTIONS.map(c => (
                <button key={c} onClick={() => setCatForm(f => ({ ...f, color: c }))}
                  style={{ width: "28px", height: "28px", borderRadius: "50%", background: c, border: catForm.color === c ? "3px solid #111" : "2px solid transparent", cursor: "pointer", boxShadow: catForm.color === c ? "0 0 0 2px #fff inset" : undefined, transition: "all .15s" }} />
              ))}
            </div>
          </div>

        </AdminDialog>
      )}

      {/* ── User Modal ── */}
      {showUserModal && (
        <AdminDialog title={editingUser ? "Edit User" : "Add User"} onClose={() => setShowUserModal(false)} watch={userForm} busy={userSaving}
          footer={requestClose => (
            <div className="adm-actions">
              <button type="button" className="adm-btn" onClick={requestClose}>Cancel</button>
              <button type="button" className="adm-btn primary" onClick={saveUser} disabled={userSaving}>
                {userSaving ? "Saving…" : editingUser ? "Save Changes" : "Add User"}
              </button>
            </div>
          )}>
          {/* No browser autofill: the admin's own saved login must never land in a customer's form.
              autoComplete off + "new-password", and field names that don't look like a login form. */}
          <form autoComplete="off" onSubmit={e => e.preventDefault()} data-user-form>
          <Field label="Full Name" required>
            <input style={inputStyle} name="qf-customer-name" autoComplete="off" value={userForm.name} onChange={e => setUserForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Rahul Sharma" />
          </Field>
          <Field label="Email" required>
            <input style={inputStyle} type="email" name="qf-customer-email" autoComplete="off" inputMode="email" autoCapitalize="none" spellCheck={false} value={userForm.email} onChange={e => setUserForm(f => ({ ...f, email: e.target.value }))} placeholder="user@example.com" />
          </Field>
          <Field label="Phone">
            <input style={inputStyle} type="tel" name="qf-customer-mobile" autoComplete="off" inputMode="tel" value={userForm.phone} onChange={e => setUserForm(f => ({ ...f, phone: e.target.value }))} placeholder="10-digit mobile number" />
          </Field>
          <Field label={editingUser ? "New Password (leave blank to keep current)" : "Password"} required={!editingUser}>
            <input style={inputStyle} type="password" name="qf-customer-new-password" autoComplete="new-password" value={userForm.password} onChange={e => setUserForm(f => ({ ...f, password: e.target.value }))} placeholder={editingUser ? "Leave blank to keep current" : "Set a password"} />
          </Field>
          <Field label="Status">
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <button type="button" onClick={() => setUserForm(f => ({ ...f, isActive: !f.isActive }))}
                style={{ width: "52px", height: "28px", borderRadius: "14px", border: "none", cursor: "pointer", background: userForm.isActive ? "#2d8a4e" : "#d1d5db", position: "relative", transition: "background .2s" }}>
                <span style={{ position: "absolute", top: "3px", left: userForm.isActive ? "26px" : "3px", width: "22px", height: "22px", borderRadius: "50%", background: "#fff", transition: "left .2s", boxShadow: "0 1px 4px rgba(0,0,0,.2)" }} />
              </button>
              <span style={{ fontSize: "13px", color: userForm.isActive ? "#16a34a" : "#6b7280", fontWeight: 600 }}>{userForm.isActive ? "Active" : "Inactive"}</span>
            </div>
          </Field>

          {userFormErr && <div style={{ background: "#fef2f2", color: "#ef4444", borderRadius: "8px", padding: "9px 14px", fontSize: "13px", marginBottom: "12px" }}>{userFormErr}</div>}
          </form>
        </AdminDialog>
      )}

      {/* ── Invoice preview ── */}
      {invoiceOrder && (
        <Suspense fallback={null}>
          <InvoicePreview order={invoiceOrder} products={products} onClose={closeInvoice} />
        </Suspense>
      )}

      {/* ── Edit order panel ── */}
      {editingOrder && token && (
        <OrderEditPanel order={editingOrder} products={products} deliveryLabel={slotLabel(editingOrder.deliverySlot || "")} deliveryCfg={deliveryCfg} token={token}
          onClose={closeEditOrder} onSaved={onOrderEdited} onPartialSave={replaceOrder} onReload={() => reloadOrderForEdit(editingOrder._id)} onUnauthorized={() => { setEditingOrder(null); logout(); }}
          onNameSaved={() => { loadOrders(); loadUsers(); }} />
      )}

      {newOrderOpen && token && (
        <NewOrderPanel products={products} deliveryCfg={deliveryCfg} token={token}
          onClose={closeNewOrder} onCreated={onOrderCreated} onEditExisting={editExistingFromNew} onUnauthorized={() => { setNewOrderOpen(false); logout(); }} />
      )}

      {/* ── Toast ── */}
      {toast && (
        <div style={{ position: "fixed", bottom: "24px", right: "24px", background: toast.ok ? "#0a1f12" : "#7f1d1d", color: toast.ok ? "#a3e635" : "#fca5a5", padding: "12px 20px", borderRadius: "10px", fontWeight: 700, fontSize: "13.5px", boxShadow: "0 4px 20px rgba(0,0,0,0.25)", zIndex: 2000, display: "flex", alignItems: "center", gap: "8px" }}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
