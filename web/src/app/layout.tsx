import type { Metadata } from "next";
import Script from "next/script";
import { Inter_Tight } from "next/font/google";
import "./globals.css";
import "@/styles/design/base.css";
import "@/styles/design/components.css";
import "@/styles/design/theme.css";
import "@/styles/design/app.css";

// Chronicle sets everything in Diatype; Inter Tight is the closest free match.
const ref = Inter_Tight({ subsets: ["latin"], variable: "--font-ref" });

export const metadata: Metadata = {
  title: "Says Who",
  description: "Opens every news link an AI search answer cites and checks the outlet, the quote, the headline and the date.",
  metadataBase: new URL("https://says-who-sv.vercel.app"),
  openGraph: {
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "A Says Who check: 13 citations, 6 wrong links, with a copied article's link struck out and the original shown under it" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={ref.variable} suppressHydrationWarning>
      <body>
        <Script src="/design/runtime.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
