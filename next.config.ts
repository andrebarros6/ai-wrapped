import type { NextConfig } from "next";

import { BASE_PATH } from "./lib/site";

// Every page is prerendered as static HTML. The one server route is the anonymous story counter
// (app/api/count, lib/count/server.ts), which receives only "a story was made from <source>".
// Served at www.barrosbuilds.com/wrapped via a rewrite in the main site.

// connect-src 'self': the browser itself refuses to send data to any other site, whatever the code does.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  basePath: BASE_PATH,
  images: { unoptimized: true },
  poweredByHeader: false,
  async headers() {
    // Production only: `next dev` needs eval for hot reload. Tests run `next start`, under these rules.
    if (process.env.NODE_ENV !== "production") return [];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
        ],
      },
      {
        // Versioned folder (scripts/vendor-duckdb.mjs), so it can be cached forever.
        source: "/duckdb/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
