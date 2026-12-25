import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const SITE_URL = "https://tejapriyan-cinematic-engine.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "TEJAX Cinematic Engine · Word-Synced Keynote & Reels Motion Studio",
  description:
    "Reusable AI motion-graphics studio and skill for beat- and word-synchronized Reels — live interactive preview with 40+ wrapping & optical transitions, WordBoundary speech alignment, captions, and QA telemetry.",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "TEJAX Cinematic Engine",
    title: "TEJAX Cinematic Engine · Precision Motion Studio",
    description:
      "Interactive browser reel studio featuring 40+ live optical & wrapping transitions, word-locked audio/SRT synchronization, and downloadable motion engine skill package.",
  },
  twitter: {
    card: "summary_large_image",
    title: "TEJAX Cinematic Engine · Motion Studio",
    description:
      "Word-synced keynote and Reels motion engine with 40+ live transitions, audio beat analysis, and downloadable agent skill bundle.",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "TEJAX Cinematic Engine",
  url: SITE_URL,
  applicationCategory: "MultimediaApplication",
  operatingSystem: "Web Browser",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  description:
    "Word-synced keynote & Reels precision motion studio with 40+ live wrapping and optical transitions, audio energy analysis, captions, and downloadable skill archive.",
  author: { "@type": "Person", name: "Teja Priyan", url: "https://github.com/TejaPriyan" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="bg-[#050505] text-white antialiased">{children}</body>
    </html>
  );
}
