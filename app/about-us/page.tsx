"use client";
import { useState, useEffect, useRef } from "react";
import { siteConfig, getDynamicStats } from "../../src/config/site";
import { useCart } from "../context/CartContext";
import { cldImg } from "../lib/img";
import { FreeDeliveryText, FreeMicrogreensText } from "../components/StoreInfoText";

const { delivery: DEL } = siteConfig;

// ── Icons ─────────────────────────────────────────────────────────────────────
function InstagramIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
    </svg>
  );
}
function FacebookIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
    </svg>
  );
}
function WhatsAppIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}
function LinkedInGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.554V9h3.565v11.452z"/>
    </svg>
  );
}
function MailSvg({ size = 20, color = "#2d8a4e" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
      <polyline points="22,6 12,13 2,6"/>
    </svg>
  );
}
function QFLogo({ height = 44, dark }: { height?: number; dark?: boolean }) {
  return <img src="/logo.webp" alt="QualiFresh" style={{ height: `${height}px`, width: "auto", display: "block", objectFit: "contain" }} />;
}



export default function AboutPage() {

  // Contact modal state
  const [showContact, setShowContact]   = useState(false);
  const [cName, setCName]               = useState("");
  const [cEmail, setCEmail]             = useState("");
  const [cMobile, setCMobile]           = useState("");
  const [cMsg, setCMsg]                 = useState("");
  const [cSent, setCSent]               = useState(false);

  const [storyImg, setStoryImg]   = useState<string>("");

  // Cart-aware WhatsApp state
  const { cart: waCart } = useCart();
  const [waProds, setWaProds]     = useState<{_id:string;name:string;price:number}[]>([]);

  // Live product data for dynamic stats (Exotic Varieties count etc.)
  const [products, setProducts] = useState<any[]>([]);
  useEffect(() => {
    fetch("/backend/api/products")
      .then(r => r.ok ? r.json() : null)
      .then((data: any[]) => { if (data && Array.isArray(data)) setProducts(data); })
      .catch(() => {});
  }, []);
  const dynamicStats = getDynamicStats(products);

  useEffect(() => {
    document.title = siteConfig.pageTitles.aboutUs;
    const loadFromLocalStorage = () => {
      try {
        const saved = localStorage.getItem("qf_farm_photos");
        const photos = saved ? (JSON.parse(saved) as {imageUrl:string}[]) : [];
        const first = photos.find(p => p.imageUrl && p.imageUrl.startsWith("https://"));
        setStoryImg(first ? first.imageUrl : "");
      } catch {}
    };
    fetch("/backend/api/farms")
      .then(r => r.ok ? r.json() : null)
      .then((data: any[]) => {
        if (data && Array.isArray(data) && data.length > 0) {
          const first = data.find((p: any) => p.imageUrl && p.imageUrl.startsWith("https://"));
          setStoryImg(first ? first.imageUrl : "");
        } else { loadFromLocalStorage(); }
      })
      .catch(loadFromLocalStorage);
  }, []);

  // Scroll-in animation observer
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>(".scroll-anim");
    if (!els.length) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => { if (e.isIntersecting) { (e.target as HTMLElement).classList.add("visible"); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    try {
      const p = localStorage.getItem("qf_products_cache");
      if (p) setWaProds(JSON.parse(p));
    } catch {}
    const onStorage = (e: StorageEvent) => {
      if (e.key === "qf_products_cache") { try { setWaProds(e.newValue ? JSON.parse(e.newValue) : []); } catch {} }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const waItems = waProds.filter(p => (waCart[p._id] || 0) > 0);
  const waTotal = waItems.reduce((s, p) => s + p.price * waCart[p._id], 0);
  const waUrl = waItems.length > 0
    ? `https://wa.me/${siteConfig.whatsapp}?text=${encodeURIComponent(
        "Hi QualiFresh! I'd like to order:\n" +
        waItems.map(p => `• ${p.name} ×${waCart[p._id]} — ₹${p.price * waCart[p._id]}`).join("\n") +
        `\n\nTotal: ₹${waTotal}`
      )}`
    : `https://wa.me/${siteConfig.whatsapp}`;

  const closeModal = () => { setShowContact(false); setCName(""); setCEmail(""); setCMobile(""); setCMsg(""); setCSent(false); };
  const emailOk  = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cEmail);
  const phoneOk  = !cMobile || /^[6-9]\d{9}$/.test(cMobile.replace(/\s+/g, "").replace(/^(\+91|91)/, ""));
  const canSend  = cEmail.trim() && emailOk && cMsg.trim() && phoneOk;

  return (
    <div style={{ background: "#f4f6f0", minHeight: "100vh", color: "#1a1a1a" }}>
      <style>{`
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
        body{overflow-x:hidden;-webkit-text-size-adjust:100%}

        /* Buttons */
        .btn-g{background:#2d8a4e;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:700;transition:all .2s}
        .btn-g:hover{background:#1f6b3a;transform:translateY(-1px);box-shadow:0 4px 14px rgba(45,138,78,.35)}
        .lift{transition:transform .25s ease,box-shadow .25s ease,border-color .25s ease}
        .lift:hover{transform:translateY(-5px);box-shadow:0 16px 40px rgba(0,0,0,.15)!important;border-color:rgba(45,138,78,0.35)!important}
        input:focus,textarea:focus{outline:none}

        /* Scroll-in animations */
        @keyframes fadeInUp{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:translateY(0)}}
        .scroll-anim{opacity:0;transform:translateY(28px);transition:none}
        .scroll-anim.visible{animation:fadeInUp .55s cubic-bezier(.22,1,.36,1) both}
        .scroll-anim.d1{animation-delay:.07s}
        .scroll-anim.d2{animation-delay:.17s}
        .scroll-anim.d3{animation-delay:.27s}
        .scroll-anim.d4{animation-delay:.37s}

        /* About grids */
        /* Stats: 4 fixed-width columns that won't stretch — centered in hero */
        .about-stats-grid { display:grid;grid-template-columns:repeat(4,minmax(130px,220px));gap:1.2rem;justify-content:center; }
        .about-stats-cell { background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:1.4rem 1rem;text-align:center;backdrop-filter:blur(6px);min-width:0; }
        .about-mv-grid    { display:grid;grid-template-columns:repeat(3,1fr);gap:1.2rem; }
        .about-steps-grid { display:grid;grid-template-columns:repeat(4,1fr);gap:1.5rem; }
        .about-story-grid { display:grid;grid-template-columns:1fr 1fr;gap:3rem;align-items:center; }
        .about-step-line  { display:block; }
        .section-heading  { font-size:clamp(1.5rem,3vw,2.1rem);font-weight:800;color:#0f1a0f; }
        .about-card-img   { height:130px; }

        /* Footer */
        .footer-grid { display:grid;grid-template-columns:1.3fr 1fr 1fr 1fr;gap:2rem; }

        @media(max-width:1024px){
          .about-stats-grid { grid-template-columns:repeat(2,minmax(130px,260px))!important;gap:1rem!important; }
          .about-mv-grid    { grid-template-columns:repeat(2,1fr)!important; }
          .about-steps-grid { grid-template-columns:repeat(2,1fr)!important; }
          .about-story-grid { grid-template-columns:1fr!important;gap:1.5rem!important; }
          .about-story-img  { display:none!important; }
          .about-step-line  { display:none!important; }
          .footer-grid      { grid-template-columns:1fr 1fr!important;gap:1.5rem!important; }
          .about-card-img   { height:110px!important; }
        }
        @media(max-width:640px){
          .about-stats-grid { grid-template-columns:repeat(2,1fr)!important; }
          .about-stats-cell { padding:1.1rem 0.8rem!important; }
          .about-mv-grid    { grid-template-columns:1fr!important; }
          .about-card-img   { height:100px!important; }
        }
        @media(max-width:480px){
          .about-stats-grid { grid-template-columns:repeat(2,1fr)!important;gap:0.6rem!important; }
          .about-stats-cell { padding:0.9rem 0.6rem!important;border-radius:12px!important; }
          .about-steps-grid { grid-template-columns:repeat(2,1fr)!important;gap:0.6rem!important; }
          .footer-grid      { grid-template-columns:1fr 1fr!important;gap:1rem!important; }
          .about-how-section  { padding:2rem 1rem!important; }
          .about-guar-section { padding:2rem 1rem!important; }
          .about-card-img   { height:88px!important; }
        }
        nextjs-portal{display:none!important}
      `}</style>


      {/* ══════════════════════════════════════════════════════
          ABOUT US CONTENT
      ══════════════════════════════════════════════════════ */}

      {/* ── 1. Hero strip ── */}
      <div style={{ background: "linear-gradient(145deg,#071812 0%,#0a2218 30%,#0f3320 70%,#1c5a3a 100%)", padding: "4rem 2rem 3rem", position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", top: "-80px", right: "-60px", width: "360px", height: "360px", borderRadius: "50%", background: "radial-gradient(circle,rgba(45,138,78,0.14) 0%,transparent 70%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: "-60px", left: "-60px", width: "280px", height: "280px", borderRadius: "50%", background: "radial-gradient(circle,rgba(163,230,53,0.06) 0%,transparent 70%)", pointerEvents: "none" }} />
        <div style={{ maxWidth: "1300px", margin: "0 auto", position: "relative" }}>
          <div style={{ textAlign: "center", marginBottom: "3rem" }}>
            <span style={{ display: "inline-block", background: "rgba(163,230,53,0.15)", border: "1px solid rgba(163,230,53,0.3)", borderRadius: "20px", padding: "5px 18px", fontSize: "11px", fontWeight: 700, color: "#d9f99d", letterSpacing: "3px", textTransform: "uppercase", marginBottom: "16px" }}>Our Story</span>
            <h1 style={{ fontSize: "clamp(1.8rem,3.5vw,2.8rem)", fontWeight: 800, color: "#fff", margin: "0 0 14px", lineHeight: 1.15 }}>
              Bringing <span style={{ color: "#a3e635" }}>Restaurant-Grade</span><br />Freshness to Your Home
            </h1>
            <p style={{ color: "rgba(255,255,255,0.65)", fontSize: "15px", maxWidth: "620px", margin: "0 auto", lineHeight: 1.8 }}>
              QualiFresh was born from a simple belief that every home deserves the same exotic, farm-fresh produce that top restaurants enjoy. Everything comes directly from our farms or partner farms we manage — no middlemen, no markets.
            </p>
          </div>
          <div className="about-stats-grid">
            {[
              { value: `${dynamicStats.exoticCount}+`, label: "Exotic Varieties",  sub: "Korean, Thai & more",   color: "#a3e635" },
              { value: "20+", label: "Farm Partners",     sub: "Trusted Pune farms",     color: "#34d399" },
              { value: "2",   label: "Cities Served",     sub: "Pune & Mumbai",          color: "#60a5fa" },
              { value: "2×",  label: "Weekly Deliveries", sub: "Wednesday & Saturday",   color: "#f59e0b" },
            ].map(s => (
              <div key={s.label} className="about-stats-cell">
                <div style={{ fontSize: "clamp(1.6rem,2.8vw,2.2rem)", fontWeight: 800, color: s.color, lineHeight: 1, marginBottom: "6px" }}>{s.value}</div>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "#fff", marginBottom: "3px" }}>{s.label}</div>
                <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.45)" }}>{s.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Wave: hero → Our Story */}
      <div style={{ lineHeight: 0, background: "#fff" }}>
        <svg viewBox="0 0 1440 48" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" style={{ display: "block", width: "100%", height: "44px" }}>
          <path d="M0,24 C360,48 720,0 1080,24 C1260,36 1360,12 1440,24 L1440,0 L0,0 Z" fill="#0f3320" />
        </svg>
      </div>

      {/* ── 2. Our Story ── */}
      <div style={{ background: "#fff", padding: "4rem 1.5rem" }}>
        <div style={{ maxWidth: "1160px", margin: "0 auto" }}>
          <div className="about-story-grid">
            <div>
              <span style={{ display: "inline-block", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "20px", padding: "4px 14px", fontSize: "11px", fontWeight: 700, color: "#16a34a", letterSpacing: "2.5px", textTransform: "uppercase", marginBottom: "14px" }}>Our Roots</span>
              <h2 style={{ fontSize: "clamp(1.4rem,2.5vw,2rem)", fontWeight: 800, color: "#0f1a0f", margin: "0 0 16px", lineHeight: 1.25 }}>From Pune's Farms<br />to Your Kitchen</h2>
              <p style={{ fontSize: "14px", color: "#4b5563", lineHeight: 1.9, marginBottom: "16px" }}>
                We started QualiFresh after seeing a gap - home cooks and health-conscious families in Pune &amp; Mumbai had no reliable way to access the specialty produce that only high-end restaurants could source. We changed that.
              </p>
              <p style={{ fontSize: "14px", color: "#4b5563", lineHeight: 1.9, marginBottom: "24px" }}>
                Today we grow with <strong style={{ color: "#166534" }}>20+ dedicated farms</strong> across the Pune region, maintain a strict cold chain, and personally inspect every batch before it ships. Every order is packed with care and delivered on your chosen day — Wednesday or Saturday.
              </p>
              <blockquote style={{ borderLeft: "4px solid #2d8a4e", paddingLeft: "1.2rem", margin: 0 }}>
                <p style={{ fontSize: "15px", color: "#1a3c2e", fontStyle: "italic", fontWeight: 600, lineHeight: 1.7, margin: "0 0 6px" }}>"Quality isn't just a word for us — it's the reason we wake up every morning."</p>
                <cite style={{ fontSize: "12.5px", color: "#6b7280", fontStyle: "normal", fontWeight: 600 }}>— Manje Gowda, Founder, QualiFresh</cite>
                <br />
                <cite style={{ fontSize: "12.5px", color: "#6b7280", fontStyle: "normal", fontWeight: 600 }}>— Rohit Gowda, Co‑Founder & CEO, QualiFresh</cite>
              </blockquote>
            </div>
            {storyImg && (
              <div className="about-story-img" style={{ borderRadius: "20px", overflow: "hidden", height: "420px", boxShadow: "0 20px 60px rgba(0,0,0,0.12)" }}>
                <img src={cldImg(storyImg, 900)} alt="Fresh farm produce" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── 3. Mission · Vision · Promise ── */}
      <div style={{ background: "#f8fdf9", padding: "4rem 1.5rem" }}>
        <div style={{ maxWidth: "1160px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
            <span style={{ display: "inline-block", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "20px", padding: "4px 14px", fontSize: "11px", fontWeight: 700, color: "#16a34a", letterSpacing: "2.5px", textTransform: "uppercase", marginBottom: "12px" }}>What Drives Us</span>
            <h2 className="section-heading">Mission, Vision &amp; Promise</h2>
          </div>
          <div className="about-mv-grid">
            {[
              { icon: "🎯", img: "/products/ourmission.jpg", stat: `${dynamicStats.exoticCount}+`, statSub: "Exotic varieties", title: "Our Mission", text: "To grow the world's finest exotic vegetables - Korean, Thai, Japanese, and beyond - accessible to every home cook and family across India, at fair prices with zero compromise on freshness and quality." },
              { icon: "🌏", img: "/products/ourvision.jpg", stat: "All India", statSub: "Our reach goal", title: "Our Vision",  text: "A future where every Indian household has access to farm-fresh, globally diverse produce. We're building the infrastructure — farm partnerships, cold chain, and community — to make that happen." },
              { icon: "🤝", img: "/products/ourpromise.jpg", stat: "Zero", statSub: "Advance required", title: "Our Promise", text: "No advance payment. Pay only after delivery. Not satisfied? We replace it, no questions asked. Every batch is inspected for freshness and quality before it leaves the farm." },
            ].map((card, i) => (
              <div key={card.title} className={`lift scroll-anim d${i + 1}`} style={{ borderRadius: "18px", overflow: "hidden", background: "#fff", border: "1.5px solid #e9ede4", boxShadow: "0 4px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
                <div className="about-card-img" style={{ overflow: "hidden", position: "relative" }}>
                  <img src={cldImg(card.img, 800)} loading="lazy" alt={card.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg,rgba(0,0,0,0.28) 0%,transparent 55%)" }} />
                  <div style={{ position: "absolute", top: "14px", left: "16px", background: "rgba(255,255,255,0.92)", borderRadius: "50%", width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 8px rgba(0,0,0,0.12)" }}>
                    <span style={{ fontSize: "22px" }}>{card.icon}</span>
                  </div>
                  <div style={{ position: "absolute", top: "12px", right: "14px", background: "rgba(255,255,255,0.92)", borderRadius: "12px", padding: "4px 10px", textAlign: "right", boxShadow: "0 2px 8px rgba(0,0,0,0.1)" }}>
                    <div style={{ fontSize: "15px", fontWeight: 800, color: "#16a34a", lineHeight: 1 }}>{card.stat}</div>
                    <div style={{ fontSize: "10px", color: "#4b5563" }}>{card.statSub}</div>
                  </div>
                </div>
                <div style={{ padding: "1.4rem" }}>
                  <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: 800, color: "#0f1a0f" }}>{card.title}</h3>
                  <p style={{ margin: 0, fontSize: "14px", color: "#4b5563", lineHeight: 1.85 }}>{card.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── 4. How It Works ── */}
      <div className="about-how-section" style={{ background: "#fff", padding: "4rem 1.5rem" }}>
        <div style={{ maxWidth: "1160px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
            <span style={{ display: "inline-block", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "20px", padding: "4px 14px", fontSize: "11px", fontWeight: 700, color: "#16a34a", letterSpacing: "2.5px", textTransform: "uppercase", marginBottom: "12px" }}>The Process</span>
            <h2 className="section-heading">From Farm to Your Doorstep</h2>
            <p style={{ color: "#6b7280", fontSize: "15px", marginTop: "8px", maxWidth: "500px", margin: "8px auto 0", lineHeight: 1.8 }}>A transparent, quality-controlled journey every single order.</p>
          </div>
          <div className="about-steps-grid">
            {[
              { step: "01", icon: "🌾", img: "/products/farmsource.jpg", title: "Farm Sourced",    desc: "Vegetables are harvested from our farms in Pune — same morning, every order." },
              { step: "02", icon: "🔬", img: "/products/qualitycheck.jpg", title: "Quality Checked", desc: "Every batch is inspected for freshness and quality before it's packed." },
              { step: "03", icon: "❄️", img: "/products/coldpack.jpg", title: "Cold Packed",     desc: "Packed in temperature-controlled conditions (2–8°C) to preserve peak freshness and nutrition." },
              { step: "04", icon: "🚚", img: "/products/delivery.webp", title: "Door Delivered",  desc: "Delivered to your door on your chosen day (Wed or Sat). Pay only after you receive." },
            ].map((s, i) => (
              <div key={s.step} className={`lift scroll-anim d${i + 1}`} style={{ borderRadius: "18px", overflow: "hidden", background: "#fff", border: "1.5px solid #e9ede4", boxShadow: "0 4px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
                <div className="about-card-img" style={{ overflow: "hidden", position: "relative" }}>
                  <img src={cldImg(s.img, 800)} loading="lazy" alt={s.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg,rgba(0,0,0,0.28) 0%,transparent 55%)" }} />
                  <div style={{ position: "absolute", top: "14px", left: "16px", background: "rgba(255,255,255,0.92)", borderRadius: "50%", width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 8px rgba(0,0,0,0.12)" }}>
                    <span style={{ fontSize: "22px" }}>{s.icon}</span>
                  </div>
                  <div style={{ position: "absolute", top: "12px", right: "14px", background: "rgba(255,255,255,0.92)", borderRadius: "12px", padding: "4px 10px", textAlign: "right", boxShadow: "0 2px 8px rgba(0,0,0,0.1)" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#16a34a", lineHeight: 1, textTransform: "uppercase", letterSpacing: "0.5px" }}>STEP</div>
                    <div style={{ fontSize: "16px", fontWeight: 800, color: "#16a34a", lineHeight: 1 }}>{s.step}</div>
                  </div>
                </div>
                <div style={{ padding: "1.4rem" }}>
                  <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: 800, color: "#0f1a0f" }}>{s.title}</h3>
                  <p style={{ margin: 0, fontSize: "14px", color: "#4b5563", lineHeight: 1.85 }}>{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── 5. Quality Guarantee strip ── */}
      <div className="about-guar-section" style={{ background: "#f4f8f5", padding: "3.5rem 1.5rem" }}>
        <div style={{ maxWidth: "1160px", margin: "0 auto", textAlign: "center" }}>
          <span style={{ display: "inline-block", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "20px", padding: "4px 16px", fontSize: "11px", fontWeight: 700, color: "#16a34a", letterSpacing: "3px", textTransform: "uppercase", marginBottom: "14px" }}>Our Guarantee</span>
          <h2 style={{ fontSize: "clamp(1.4rem,2.8vw,2rem)", fontWeight: 800, color: "#0f1a0f", margin: "0 0 2.5rem" }}>Why Thousands Trust QualiFresh</h2>
          <div className="about-stats-grid">
            {[
              { icon: "💳", img: "/products/noadvance.jpg", stat: "₹0",   statSub: "Upfront cost",   title: "No Advance Payment",  desc: "Order on WhatsApp, pay only after delivery. Zero financial risk — ever." },
              { icon: "🔄", img: "/products/free.webp", stat: "100%", statSub: "Satisfaction",    title: "Free Replacement",    desc: "Not happy with freshness? We replace it, no questions asked, same week." },
              { icon: "❄️", img: "/products/coldpack.jpg", stat: "2–8°C", statSub: "Preserved",     title: "Cold Chain Assured",  desc: "From 37°C farm to your door at 2–8°C. Nutrition and flavour fully preserved." },
              { icon: "🌱", img: "/products/sustainable.jpg", stat: "20+",  statSub: "Farm partners",  title: "Sustainably Sourced", desc: "Eco packaging, local farm partnerships, and minimum-waste operations." },
            ].map((g, i) => (
              <div key={g.title} className={`lift scroll-anim d${i + 1}`} style={{ borderRadius: "18px", overflow: "hidden", background: "#fff", border: "1.5px solid #e9ede4", boxShadow: "0 4px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
                <div className="about-card-img" style={{ overflow: "hidden", position: "relative" }}>
                  <img src={cldImg(g.img, 800)} loading="lazy" alt={g.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg,rgba(0,0,0,0.28) 0%,transparent 55%)" }} />
                  <div style={{ position: "absolute", top: "14px", left: "16px", background: "rgba(255,255,255,0.92)", borderRadius: "50%", width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 8px rgba(0,0,0,0.12)" }}>
                    <span style={{ fontSize: "22px" }}>{g.icon}</span>
                  </div>
                  <div style={{ position: "absolute", top: "12px", right: "14px", background: "rgba(255,255,255,0.92)", borderRadius: "12px", padding: "4px 10px", textAlign: "right", boxShadow: "0 2px 8px rgba(0,0,0,0.1)" }}>
                    <div style={{ fontSize: "15px", fontWeight: 800, color: "#16a34a", lineHeight: 1 }}>{g.stat}</div>
                    <div style={{ fontSize: "10px", color: "#4b5563" }}>{g.statSub}</div>
                  </div>
                </div>
                <div style={{ padding: "1.4rem" }}>
                  <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: 800, color: "#0f1a0f" }}>{g.title}</h3>
                  <p style={{ margin: 0, fontSize: "14px", color: "#4b5563", lineHeight: 1.85 }}>{g.desc}</p>
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: "2.5rem", display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
            <a href="/products" className="btn-g" style={{ padding: "13px 28px", fontSize: "14px", borderRadius: "10px", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "7px" }}>🛒 Shop Now</a>
            {/* <a href={waUrl} target="_blank" rel="noreferrer"
              style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "13px 28px", fontSize: "14px", fontWeight: 700, borderRadius: "10px", background: "#25d366", color: "#fff", textDecoration: "none", fontFamily: "inherit" }}>
              <WhatsAppIcon size={16} /> Order on WhatsApp
            </a> */}
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <footer style={{ background: "linear-gradient(180deg,#081812 0%,#060f0c 100%)", color: "#fff" }}>
        <div style={{ lineHeight: 0, marginTop: "-1px" }}>
          <svg viewBox="0 0 1440 40" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" style={{ display: "block", width: "100%", height: "40px" }}>
            <path d="M0,20 C360,40 720,0 1080,20 C1260,30 1360,14 1440,20 L1440,0 L0,0 Z" fill="#1a4a2e" />
          </svg>
        </div>
        <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "2.5rem 1.5rem 1.5rem" }}>
          <div className="footer-grid" style={{ marginBottom: "2.5rem" }}>
            <div>
              <div style={{ marginBottom: "14px" }}><QFLogo height={38} dark /></div>
              <p style={{ fontSize: "13px", color: "rgba(255,255,255,0.5)", lineHeight: 1.8, maxWidth: "230px" }}>{siteConfig.footer.about}</p>
              <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
                {siteConfig.social.instagram && (
                  <a href={siteConfig.social.instagram} target="_blank" rel="noreferrer" aria-label="Instagram"
                    style={{ width: "36px", height: "36px", background: "linear-gradient(135deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)", borderRadius: "9px", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", textDecoration: "none" }}>
                    <InstagramIcon />
                  </a>
                )}
                {siteConfig.social.facebook && (
                  <a href={siteConfig.social.facebook} target="_blank" rel="noreferrer" aria-label="Facebook"
                    style={{ width: "36px", height: "36px", background: "#1877f2", borderRadius: "9px", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", textDecoration: "none" }}>
                    <FacebookIcon />
                  </a>
                )}
                <a href={`https://wa.me/${siteConfig.whatsapp}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"
                  style={{ width: "36px", height: "36px", background: "#25d366", borderRadius: "9px", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", textDecoration: "none" }}>
                  <WhatsAppIcon size={18} />
                </a>
                <a href="https://www.linkedin.com/in/rohit-gowda-3977411b2/" target="_blank" rel="noreferrer" aria-label="LinkedIn"
                  style={{ width: "36px", height: "36px", background: "#0A66C2", borderRadius: "9px", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", textDecoration: "none" }}>
                  <LinkedInGlyph size={18} />
                </a>
              </div>
            </div>
            <div>
              <h4 style={{ color: "#f0c040", fontWeight: 700, marginBottom: "14px", fontSize: "12.5px", letterSpacing: "1.5px", textTransform: "uppercase" }}>Quick Links</h4>
              {[
                { label: "Home",       href: "/"          },
                { label: "Products",   href: "/products"  },
                { label: "About Us",   href: "/about-us"  },
                { label: "Our Farms",  href: "/our-farms" },
                { label: "Contact Us", href: "/contact"   },
              ].map(link => (
                <a key={link.label} href={link.href}
                  style={{ display: "block", color: "rgba(255,255,255,0.5)", fontSize: "13px", marginBottom: "9px", textDecoration: "none", transition: "color .2s" }}
                  onMouseEnter={e => (e.currentTarget.style.color = "#d4a017")}
                  onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.5)")}>
                  {link.label}
                </a>
              ))}
            </div>
            <div>
              <h4 style={{ color: "#f0c040", fontWeight: 700, marginBottom: "14px", fontSize: "12.5px", letterSpacing: "1.5px", textTransform: "uppercase" }}>Contact</h4>
              <div style={{ fontSize: "13px", color: "rgba(255,255,255,0.6)", lineHeight: 2 }}>
                <div>📞 <a href={`tel:${siteConfig.phone}`} style={{ color: "inherit", textDecoration: "none" }}>{siteConfig.phoneDisplay}</a></div>
                <div>✉️ <a href={`mailto:${siteConfig.email}`} style={{ color: "inherit", textDecoration: "none" }}>{siteConfig.email}</a></div>
                <div>📍 {siteConfig.address}</div>
                <div>📅 {DEL.days.join(" & ")}</div>
              </div>
            </div>
            <div>
              <h4 style={{ color: "#f0c040", fontWeight: 700, marginBottom: "14px", fontSize: "12.5px", letterSpacing: "1.5px", textTransform: "uppercase" }}>Delivery Info</h4>
              <div style={{ fontSize: "13px", color: "rgba(255,255,255,0.6)", lineHeight: 2 }}>
                <div>📦 Min order: ₹{DEL.minOrder}</div>
                <div>🚚 <FreeDeliveryText /></div>
                <div>🎁 <FreeMicrogreensText /></div>
                <div>⏰ Order by {DEL.orderCutoff.wednesday} for Wed</div>
                <div>⏰ Order by {DEL.orderCutoff.saturday} for Sat</div>
              </div>
            </div>
          </div>
          <div style={{ borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: "1.2rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
            <p style={{ fontSize: "14px", color: "rgba(255,255,255,0.6)" }}>
              © {new Date().getFullYear()} {siteConfig.name} — {siteConfig.tagline}. All rights reserved. &nbsp;|&nbsp; {siteConfig.footer.developer}{" "}
              <a href={siteConfig.footer.developerUrl} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "underline", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                {siteConfig.footer.developerName}
                <span style={{ width: "13px", height: "13px", background: "#0A66C2", borderRadius: "3px", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <LinkedInGlyph size={8} />
                </span>
              </a>
            </p>
            <p style={{ fontSize: "14px", color: "rgba(255,255,255,0.6)" }}>
              {siteConfig.footer.tagline}
            </p>
          </div>
        </div>
      </footer>

    </div>
  );
}
