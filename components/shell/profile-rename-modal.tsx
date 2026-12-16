"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { MotionConfig } from "framer-motion";
import { X } from "lucide-react";
import { ModalShell } from "@/components/shared/modal-shell";
import { useIsMobile } from "@/lib/hooks";
import { haptics } from "@/lib/haptics";
import { useProfile } from "@/lib/profile-store";
import { cn } from "@/lib/utils";
import { usernameSchema } from "@/lib/profile-validation";

type FormData = z.infer<typeof usernameSchema>;

/** Shared rename modal. Rendered once at the app root; opened either by the
 *  profile menu ("Rename") or the hub's first-login gate. Drives the shared
 *  username in the profile store so the avatar + greeting stay in sync. */
export function ProfileRenameModal() {
  const router = useRouter();
  const { username, renameOpen, renameMode, closeRename, rename } = useProfile();
  const isMobile = useIsMobile();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(usernameSchema),
  });

  // Prefill the current name each time the modal opens (rename flow); first
  // entry stays blank.
  React.useEffect(() => {
    if (renameOpen) reset({ username: renameMode === "rename" ? (username ?? "") : "" });
  }, [renameOpen, renameMode, username, reset]);

  const onSubmit = async (data: FormData) => {
    haptics.impact();
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch("/api/profile/username", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: controller.signal,
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || typeof result?.username !== "string") {
        toast.error(result?.error ?? "Unable to save your name. Please try again.");
        haptics.error();
        return;
      }
      rename(result.username);
      toast.success(renameMode === "rename" ? "Name updated" : `Welcome, ${result.username}`);
      haptics.success();
      router.refresh();
    } catch {
      toast.error("Unable to save your name. Check your connection and try again.");
      haptics.error();
    } finally {
      window.clearTimeout(timeout);
    }
  };

  return (
    <MotionConfig transition={{ duration: 0.25, ease: "easeOut" }}>
      <ModalShell open={renameOpen} onClose={() => { if (!isSubmitting) closeRename(); }} variant={isMobile ? "sheet" : "centered"}>
        <div className="flex flex-col gap-6 p-6">
          {renameMode === "rename" && (
            <button
              type="button"
              onClick={() => { if (!isSubmitting) closeRename(); }}
              aria-label="Close"
              disabled={isSubmitting}
              className="glass-btn-base glass-btn-ghost absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-field text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className="text-center">
            <h2 className="text-lg font-semibold text-foreground">
              {renameMode === "rename" ? "Rename your profile" : "What should we call you?"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              This will be your display name across the app.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <div className="relative">
              <label htmlFor="profile-username" className="sr-only">
                Username
              </label>
              <input
                {...register("username")}
                id="profile-username"
                type="text"
                autoComplete="off"
                autoFocus
                placeholder="Enter your name"
                className={cn(
                  "glass-input w-full px-4 py-3 text-base text-foreground placeholder:text-muted-foreground/60 lg:text-sm",
                  "focus:outline-none focus:ring-2 focus:ring-white/20",
                  errors.username && "border-red-500/50"
                )}
                disabled={isSubmitting}
              />
              {errors.username && (
                <p className="absolute bottom-[-20px] left-0 text-xs text-red-400">
                  {errors.username.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className={cn(
                "glass-btn-primary w-full py-3 rounded-field font-medium transition-all",
                "whileTap:scale-[0.98]",
                isSubmitting && "opacity-50 cursor-wait"
              )}
            >
              {isSubmitting ? "Saving..." : "Continue"}
            </button>
          </form>
        </div>
      </ModalShell>
    </MotionConfig>
  );
}
