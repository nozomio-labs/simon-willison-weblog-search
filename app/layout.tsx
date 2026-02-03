import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Source_Sans_3, Source_Serif_4, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const siteUrl = "https://simon-willison.trynia.ai";
const title = "Simon Willison’s Weblog Search – AI-Powered Archive";
const description =
  "Search Simon Willison’s weblog with AI. Explore essays, TILs, and notes on Datasette, SQLite, LLMs, and the modern web. Powered by Nia.";

export const metadata: Metadata = {
  title: {
    default: title,
    template: "%s | Simon Willison’s Weblog Search",
  },
  description,
  keywords: [
    "Simon Willison",
    "Datasette",
    "SQLite",
    "TILs",
    "Weblog",
    "Data journalism",
    "LLMs",
    "AI tooling",
    "AI search",
    "blog search",
    "Nia",
  ],
  authors: [{ name: "Simon Willison", url: "https://simonwillison.net" }],
  creator: "Simon Willison",
  metadataBase: new URL(siteUrl),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title,
    description,
    url: siteUrl,
    siteName: "Simon Willison’s Weblog Search",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    creator: "@simonw",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${sourceSans.variable} ${sourceSerif.variable} ${jetbrainsMono.variable} antialiased`}
      >
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  );
}
