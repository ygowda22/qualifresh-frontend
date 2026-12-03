import type { NextConfig } from "next";

// Backend the website talks to. On Vercel/Netlify it comes from NEXT_PUBLIC_API_URL (unchanged).
// On this computer it is ALWAYS the local backend, so a local test can never reach the live API,
// even if NEXT_PUBLIC_API_URL is set to another address (shell, copied env file, ...).
const LOCAL_API = "http://localhost:4000";
const deployed = !!(process.env.VERCEL || process.env.NETLIFY);
if (!deployed) {
  const asked = process.env.NEXT_PUBLIC_API_URL;
  if (asked && asked.replace(/\/+$/, "") !== LOCAL_API) {
    console.warn(`\n⚠ Running on this computer: NEXT_PUBLIC_API_URL "${asked}" ignored — using ${LOCAL_API} (local backend only).\n`);
  }
  process.env.NEXT_PUBLIC_API_URL = LOCAL_API; // server code (pages, /api routes) reads this at runtime
}
const API = process.env.NEXT_PUBLIC_API_URL || LOCAL_API;

const nextConfig: NextConfig = {
  // local only: also fixed in the built code, so a stray value can't come back in
  ...(deployed ? {} : { env: { NEXT_PUBLIC_API_URL: LOCAL_API } }),
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com", pathname: "/**" },
      // Google Cloud Storage bucket (image migration from Cloudinary)
      { protocol: "https", hostname: "storage.googleapis.com", pathname: "/**" },
    ],
  },
  // Proxy /backend/* → backend server (runs server-side, so localhost works from mobile too)
  async rewrites() {
    return [
      {
        source: "/backend/:path*",
        destination: `${API}/:path*`,
      },
    ];
  },
};

export default nextConfig;
