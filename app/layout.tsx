import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Raleway } from "next/font/google";
import ServiceWorkerRegister from "@/components/service-worker";
import { SplashIntro } from "@/components/shell/splash-intro";
import "./globals.css";

const raleway = Raleway({
  subsets: ["latin"],
  variable: "--font-raleway",
});

export const metadata: Metadata = {
  title: "Traqen",
  description:
    "Track job applications, hackathons, tasks, notes and learning plans in one place.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Traqen",
  },
  icons: {
    icon: [
      { url: "/icon-16.png", sizes: "16x16",  type: "image/png" },
      { url: "/icon-32.png", sizes: "32x32",  type: "image/png" },
      { url: "/icon-96.png", sizes: "96x96",  type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/icon-180.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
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
        className={`${raleway.variable} bg-background text-foreground antialiased`}
      >
        {/* Splash intro renders before the app markup so its inline script can
            cover the first paint before the dashboard is shown. */}
        <SplashIntro />
        {/* App-only providers (profile store, motion config, learning-plan
            background, toaster, rename modal) live in app/(app)/layout.tsx so
            the login page does not download them. */}
        {children}
        <ServiceWorkerRegister />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
