import type { Metadata } from "next";
import Script from "next/script";
import { Lora, Inter } from "next/font/google";
import "./globals.css";
import "@/styles/design/base.css";
import "@/styles/design/components.css";
import "@/styles/design/theme.css";
import "@/styles/design/app.css";

// Kelp's own faces: Lora for headlines and claims, Inter for everything else.
const display = Lora({ subsets: ["latin"], variable: "--font-ref-display", style: ["normal", "italic"] });
const body = Inter({ subsets: ["latin"], variable: "--font-ref-body" });

export const metadata: Metadata = {
  title: "Says Who",
  description: "Opens every news link an AI search answer cites and checks the outlet, the quote, the headline and the date.",
  metadataBase: new URL("https://says-who-eta.vercel.app"),
  openGraph: {
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "A Says Who check: 13 citations, 6 wrong links, with a copied article's link struck out and the original shown under it" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <body>
        <Script src="/design/runtime.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
