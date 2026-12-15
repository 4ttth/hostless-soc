import type { Metadata, Viewport } from "next";
import { MotionProvider } from "@/components/motion/provider";
import { PwaRegister } from "@/components/pwa-register";
import { SoundBoot } from "@/components/sound-boot";
import { Toaster } from "@/components/ui/sonner";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Makes the Open Graph image URL absolute; same fallback chain as email links (lib/notify/outbox.ts).
  metadataBase: new URL(process.env.APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000"),
  title: "Hostless",
  description: "Communities run by an AI host, safe to meet in person.",
  applicationName: "Hostless",
  appleWebApp: { capable: true, title: "Hostless", statusBarStyle: "black-translucent" },
  icons: {
    // /favicon.ico comes from app/favicon.ico automatically.
    icon: [
      { url: "/icons/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    title: "Hostless",
    description: "Communities run by an AI host, safe to meet in person.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Hostless: communities run by an AI host" }],
  },
  twitter: { card: "summary_large_image", images: ["/og-image.png"] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef2ef" },
    { media: "(prefers-color-scheme: dark)", color: "#090d12" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <MotionProvider>{children}</MotionProvider>
        <Toaster />
        <PwaRegister />
        <SoundBoot />
      </body>
    </html>
  );
}
