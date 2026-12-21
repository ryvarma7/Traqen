"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Toaster } from "sonner";
import { MotionProvider } from "@/components/shared/motion-provider";
import { ProfileProvider, useProfile, type InitialProfile } from "@/lib/profile-store";
import { LearningPlanBackgroundProvider } from "@/components/tracks/learning-plan-background";
import { CommandPalette } from "@/components/shell/command-palette";

const ProfileRenameModal = dynamic(
  () =>
    import("@/components/shell/profile-rename-modal").then(
      (mod) => mod.ProfileRenameModal
    ),
  { ssr: false }
);

/** Loads the rename modal chunk only once it has been opened at least once. */
function LazyRenameModal() {
  const { renameOpen } = useProfile();
  const [mounted, setMounted] = React.useState(renameOpen);
  React.useEffect(() => {
    if (renameOpen) setMounted(true);
  }, [renameOpen]);
  if (!mounted) return null;
  return <ProfileRenameModal />;
}

/**
 * Client providers for the authenticated app only. Mounted from
 * app/(app)/layout.tsx so /login stays free of the app shell's runtime.
 */
export function AppProviders({
  children,
  initialProfile,
}: {
  children: React.ReactNode;
  initialProfile?: InitialProfile | null;
}) {
  return (
    <MotionProvider>
      <ProfileProvider initialProfile={initialProfile}>
        <LearningPlanBackgroundProvider>{children}</LearningPlanBackgroundProvider>
        <LazyRenameModal />
        <CommandPalette />
      </ProfileProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          classNames: {
            toast: "!rounded-card !border !border-border !bg-card-hover !text-foreground !text-sm !shadow-modal !p-3.5 !gap-3",
            title: "!text-sm !font-semibold !text-foreground",
            description: "!mt-0.5 !text-xs !leading-relaxed !text-muted-foreground",
            actionButton: "!my-auto !ml-2 !inline-flex !min-h-10 !items-center !justify-center !rounded-field !bg-white !px-3.5 !text-xs !font-semibold !text-black !shadow-none transition-opacity hover:!opacity-85",
            icon: "!mt-0 !shrink-0",
          },
        }}
      />
    </MotionProvider>
  );
}
