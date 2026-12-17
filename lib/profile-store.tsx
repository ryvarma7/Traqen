"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

/**
 * Shared client-side profile store. One fetch of the signed-in user's profile
 * (username) serves the top-bar avatar and the rename modal on
 * every page, and keeps the hub greeting in sync after a rename without
 * re-hydrating the whole tree.
 *
 * The real Google email stays server-side and never crosses the UI boundary.
 *
 * The rename modal's open state lives here too, so the hub's first-login
 * popup and the profile menu's "Rename" stay perfectly in sync: there is
 * only ever one modal, opened by calling openRename(mode).
 */

export type RenameMode = "first" | "rename";

export type InitialProfile = {
  username: string | null;
  avatar: string | null;
};

interface ProfileState {
  username: string | null;
  /** Same-origin avatar URL when the Google account has a profile photo. */
  avatar: string | null;
  /** Set once the first fetch resolves (success or not) so the hub gate
   *  never waits forever on a hung request. */
  loaded: boolean;
}

interface ProfileContextValue extends ProfileState {
  renameOpen: boolean;
  renameMode: RenameMode;
  openRename: (mode?: RenameMode) => void;
  closeRename: () => void;
  /** Persisted a rename — update the shared username + close the modal. */
  rename: (username: string) => void;
}

const ProfileContext = React.createContext<ProfileContextValue | null>(null);

export function ProfileProvider({
  children,
  initialProfile,
}: {
  children: React.ReactNode;
  /** Server-read profile from the app layout, so the shell does not need a
   *  client fetch on entry. Omitted in tests/fallbacks, which keep the fetch. */
  initialProfile?: InitialProfile | null;
}) {
  const pathname = usePathname();
  const publicRoute = pathname === "/login" || pathname === "/signup";
  const hasInitial = initialProfile !== undefined && initialProfile !== null;
  const initialUsername = initialProfile?.username ?? null;
  const initialAvatar = initialProfile?.avatar ?? null;
  const [profile, setProfile] = React.useState<ProfileState>(() =>
    initialProfile
      ? { username: initialUsername, avatar: initialAvatar, loaded: true }
      : { username: null, avatar: null, loaded: false }
  );
  const [renameOpen, setRenameOpen] = React.useState(false);
  const [renameMode, setRenameMode] = React.useState<RenameMode>("rename");

  // Load once when entering the app, not on the public login page or on every
  // section change. Clear the previous user's display state on logout.
  React.useEffect(() => {
    setRenameOpen(false);
    if (publicRoute) {
      setProfile({ username: null, avatar: null, loaded: true });
      return;
    }
    if (hasInitial) {
      // Layout already supplied the profile; keep it across section changes.
      setProfile((prev) =>
        prev.loaded ? prev : { username: initialUsername, avatar: initialAvatar, loaded: true }
      );
      return;
    }
    setProfile({ username: null, avatar: null, loaded: false });

    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    (async () => {
      try {
        const res = await fetch("/api/profile", {
          cache: "no-store", signal: controller.signal,
        });
        const data = (await res.json().catch(() => null)) as
          | { username?: string | null; avatar?: string | null }
          | null;
        if (active && res.ok) {
          setProfile({
            username: typeof data?.username === "string" ? data.username : null,
            avatar: typeof data?.avatar === "string" ? data.avatar : null,
            loaded: true,
          });
        }
      } catch {
        // Network failures must not leave onboarding waiting forever.
      } finally {
        window.clearTimeout(timeout);
        if (active) setProfile((p) => ({ ...p, loaded: true }));
      }
    })();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [publicRoute, hasInitial, initialUsername, initialAvatar]);

  const openRename = React.useCallback((mode: RenameMode = "rename") => {
    setRenameMode(mode);
    setRenameOpen(true);
  }, []);

  const closeRename = React.useCallback(() => setRenameOpen(false), []);

  const rename = React.useCallback((username: string) => {
    setProfile((p) => ({ ...p, username }));
    setRenameOpen(false);
  }, []);

  const value = React.useMemo<ProfileContextValue>(
    () => ({ ...profile, renameOpen, renameMode, openRename, closeRename, rename }),
    [profile, renameOpen, renameMode, openRename, closeRename, rename]
  );

  return (
    <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
  );
}

export function useProfile() {
  const ctx = React.useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used within ProfileProvider");
  return ctx;
}
