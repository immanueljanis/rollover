import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://rollover-jet.vercel.app"),
  title: "Rollover — Liquid Staking for Perishable AI Capacity",
  description:
    "Your AI credit doesn't roll over. Now it does, as yield. ERC-4626 vault, Uniswap v4 compounding, ENSv2 LiveResolver, and HTTP 402 gasless payments.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/logo-icon.png", sizes: "512x512", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    url: "https://rollover-jet.vercel.app",
    siteName: "Rollover",
    title: "Rollover — Your AI credit doesn't roll over. Now it does, as yield.",
    description:
      "A liquid staking token for perishable AI capacity: ERC-4626 vault, Uniswap v4 compounding, ENSv2 LiveResolver, and HTTP 402 gasless payments.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Rollover — Your AI credit doesn't roll over. Now it does, as yield.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Rollover — Your AI credit doesn't roll over. Now it does, as yield.",
    description:
      "A liquid staking token for perishable AI capacity: ERC-4626 vault, Uniswap v4 compounding, ENSv2 LiveResolver, and HTTP 402 gasless payments.",
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0d0b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${instrumentSerif.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
