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
  title: "Rollover",
  description:
    "A liquid staking token for perishable AI capacity: where each epoch's capacity went, the rCAP exchange rate, the live quote and every rejected agent action.",
  icons: {
    apple: "/logo-icon.png",
  },
  openGraph: {
    title: "Rollover — Your AI credit doesn't roll over. Now it does, as yield.",
    description:
      "A liquid staking token for perishable AI capacity: ERC-4626 vault, Uniswap v4 compounding, ENSv2 LiveResolver, and HTTP 402 gasless payments.",
    images: [{ url: "/og-banner.jpg", width: 1376, height: 768, alt: "Rollover — Your AI credit doesn't roll over. Now it does, as yield." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Rollover — Your AI credit doesn't roll over. Now it does, as yield.",
    description:
      "A liquid staking token for perishable AI capacity: ERC-4626 vault, Uniswap v4 compounding, ENSv2 LiveResolver, and HTTP 402 gasless payments.",
    images: ["/og-banner.jpg"],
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
