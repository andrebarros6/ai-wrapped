import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { DM_Mono, DM_Sans, Syne } from "next/font/google";
import Link from "next/link";

import { MAIN_SITE_URL, REPO_URL, SITE_URL } from "@/lib/site";

import "./globals.css";

// next/font downloads these at build time and serves them from our own origin.
const syne = Syne({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--font-syne" });
const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-dm-sans" });
const dmMono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-dm-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "AI Wrapped 2026 · your AI year, wrapped",
  description:
    "Your year with Claude, ChatGPT or any AI as story cards you can share and compare. 30 seconds with one prompt; your chats never reach our server.",
  alternates: { canonical: SITE_URL },
  openGraph: {
    title: "AI Wrapped 2026",
    description: "Your AI year, wrapped: eight cards about your 2026 with Claude, ChatGPT or any AI.",
    url: SITE_URL,
    siteName: "Barros Builds",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#1c1a17" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${syne.variable} ${dmSans.variable} ${dmMono.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <nav aria-label="Barros Builds" className="px-6 pt-4 font-mono text-xs">
          <a
            href={MAIN_SITE_URL}
            data-testid="home-link"
            className="text-muted! no-underline! transition-colors hover:text-cream!"
          >
            ← barrosbuilds.com · more products
          </a>
        </nav>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line px-6 py-8 font-mono text-sm text-muted">
          <div className="mx-auto flex max-w-3xl flex-wrap gap-x-6 gap-y-2">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <a href={REPO_URL}>Source on GitHub</a>
            <span className="ml-auto">
              Built by <a href={MAIN_SITE_URL}>Barros Builds</a>
            </span>
          </div>
        </footer>
        {/* Cookieless page views only. No custom events. The standard path, so behind the
            barrosbuilds.com rewrite the main site's analytics count /wrapped too (the default
            project-specific path only exists on this project's own domain). */}
        <Analytics scriptSrc="/_vercel/insights/script.js" endpoint="/_vercel/insights" />
      </body>
    </html>
  );
}
