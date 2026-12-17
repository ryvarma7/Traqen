import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Raleway } from "next/font/google";
import ServiceWorkerRegister from "@/components/service-worker";
import { ProfileProvider } from "@/lib/profile-store";
import { ProfileRenameModal } from "@/components/shell/profile-rename-modal";
import { SplashIntro } from "@/components/shell/splash-intro";
import { MotionProvider } from "@/components/shared/motion-provider";
import { LearningPlanBackgroundProvider } from "@/components/tracks/learning-plan-background";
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
    <html lang="en">
      <body
        className={`${raleway.variable} bg-background text-foreground antialiased`}
      >
        {/*
         * ProfileProvider sits at the app root so the top-bar avatar (in every
         * PageTransition) and the rename modal share one fetch of the user's
         * profile + one modal open-state. ProfileRenameModal renders from that
         * store and is mounted once here.
         */}
        <MotionProvider>
          <ProfileProvider>
            <LearningPlanBackgroundProvider>{children}</LearningPlanBackgroundProvider>
            <ProfileRenameModal />
          </ProfileProvider>
          <ServiceWorkerRegister />
          <SplashIntro />
          <Analytics />
          <SpeedInsights />
          <Toaster position="top-right" toastOptions={{
            classNames: {
              toast: "!rounded-card !border !border-border !bg-card-hover !text-foreground !text-sm !shadow-modal !p-3.5 !gap-3",
              title: "!text-sm !font-semibold !text-foreground",
              description: "!mt-0.5 !text-xs !leading-relaxed !text-muted-foreground",
              actionButton: "!my-auto !ml-2 !inline-flex !min-h-10 !items-center !justify-center !rounded-field !bg-white !px-3.5 !text-xs !font-semibold !text-black !shadow-none transition-opacity hover:!opacity-85",
              icon: "!mt-0 !shrink-0",
            },
          }} />
        </MotionProvider>
      </body>
    </html>
  );
}
