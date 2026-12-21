"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { Bell, ChevronUp, Database, LogOut, PenLine } from "lucide-react";
import { logOut } from "@/lib/actions/auth";
import { haptics } from "@/lib/haptics";
import { useIsMobile } from "@/lib/hooks";
import { useProfile } from "@/lib/profile-store";
import { ModalShell } from "@/components/shared/modal-shell";
import dynamic from "next/dynamic";
import { useEverOpened } from "@/lib/use-ever-opened";

const NotificationSettings = dynamic(
  () =>
    import("@/components/notifications/notification-settings").then(
      (mod) => mod.NotificationSettings
    ),
  { ssr: false }
);

const DataSettings = dynamic(
  () =>
    import("@/components/settings/data-settings").then((mod) => mod.DataSettings),
  { ssr: false }
);
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/** Initials avatar — two-letter monogram from the display name. */
function avatarLabel(name: string | null) {
  const parts = (name ?? "").trim().split(/[\s_-]+/).filter(Boolean);
  if (parts.length === 0) return "U";
  const first = parts[0][0] ?? "";
  const last = parts[parts.length - 1]?.[0] ?? "";
  return (first + (parts.length > 1 ? last : "")).toUpperCase();
}

/** Round profile button — tap to open the profile menu.
 *
 *  Two presentations, sharing one set of open/close state:
 *  - `icon` (default): a circular monogram for the mobile top bar.
 *  - `rail`: a full-width row showing the whole username, pinned to the
 *    bottom of the desktop sidebar. Its panel opens UPWARD, because there is
 *    no room below the bottom edge of the viewport.
 */
export function ProfileMenu({ variant = "icon" }: { variant?: "icon" | "rail" }) {
  const { username, avatar, openRename } = useProfile();
  const [avatarFailed, setAvatarFailed] = React.useState(false);
  React.useEffect(() => setAvatarFailed(false), [avatar]);
  const showAvatar = Boolean(avatar) && !avatarFailed;
  const isMobile = useIsMobile();
  const [open, setOpen] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const notificationsMounted = useEverOpened(notificationsOpen);
  const [dataOpen, setDataOpen] = React.useState(false);
  const dataMounted = useEverOpened(dataOpen);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const isRail = variant === "rail";

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    // Dismiss on any outside click (pointerdown beats click, so the avatar
    // toggle doesn't re-open what the outside handler just closed). The
    // mobile sheet is portalled to <body>, outside rootRef, so it relies on
    // ModalShell's backdrop/Escape instead — an outside-pointerdown check
    // here would close the sheet on pointerdown before its buttons fire.
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    if (!isMobile) document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, isMobile]);

  const close = React.useCallback(() => setOpen(false), []);
  const openNotifications = React.useCallback(() => {
    setOpen(false);
    setNotificationsOpen(true);
  }, []);
  const openData = React.useCallback(() => {
    setOpen(false);
    setDataOpen(true);
  }, []);

  return (
    <div className={cn("relative", isRail && "w-full")} ref={rootRef}>
      <motion.button
        whileTap={{ scale: 0.97 }}
        onTap={() => haptics.tap()}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        aria-label={isRail ? `Profile menu for ${username ?? "user"}` : "Profile menu"}
        className={cn(
          "select-none transition-all",
          isRail
            ? "focus-ring flex w-full items-center gap-2.5 rounded-field px-2 py-2 text-left hover:bg-white/[0.06]"
            : "flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/5 text-sm font-semibold text-foreground hover:border-white/30 hover:bg-white/10 lg:h-8 lg:w-8"
        )}
      >
        <span
          className={cn(
            "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 font-semibold text-foreground",
            isRail ? "h-7 w-7 text-xs" : "h-full w-full text-sm"
          )}
        >
          {showAvatar ? (
            <Image
              src={avatar as string}
              alt=""
              width={isRail ? 28 : 44}
              height={isRail ? 28 : 44}
              unoptimized
              className="h-full w-full object-cover"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            avatarLabel(username)
          )}
        </span>

        {isRail && (
          <>
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
              {username ?? "Profile"}
            </span>
            <ChevronUp
              className={cn(
                "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
                open && "rotate-180"
              )}
              strokeWidth={1.75}
            />
          </>
        )}
      </motion.button>

      {!isMobile && (
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, filter: "blur(8px)", scale: 0.98 }}
              animate={{ opacity: 1, filter: "blur(0px)", scale: 1 }}
              exit={{ opacity: 0, filter: "blur(8px)", scale: 0.98 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className={cn(
                "glass-modal absolute z-50 overflow-hidden rounded-card",
                // Rail is pinned to the bottom of the viewport, so the panel
                // grows upward from it; the icon variant has room below.
                isRail
                  ? "bottom-full left-0 right-0 mb-1.5 w-full origin-bottom-left"
                  : "right-0 top-full mt-2 w-72 origin-top-right"
              )}
            >
              <MenuItems
                username={username}
                onClose={close}
                onRename={openRename}
                onNotifications={openNotifications}
                onData={openData}
              />
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {isMobile && (
        <ModalShell open={open} onClose={close} variant="sheet">
          <div className="pb-safe-sm px-2 pt-1">
            <MenuItems
              username={username}
              onClose={close}
              onRename={openRename}
              onNotifications={openNotifications}
              onData={openData}
            />
          </div>
        </ModalShell>
      )}

      {notificationsMounted && (
        <NotificationSettings
          open={notificationsOpen}
          onClose={() => setNotificationsOpen(false)}
        />
      )}

      {dataMounted && (
        <DataSettings open={dataOpen} onClose={() => setDataOpen(false)} />
      )}
    </div>
  );
}

function MenuItems({
  username,
  onClose,
  onRename,
  onNotifications,
  onData,
}: {
  username: string | null;
  onClose: () => void;
  onRename: () => void;
  onNotifications: () => void;
  onData: () => void;
}) {
  const [loggingOut, setLoggingOut] = React.useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    haptics.warning();

    try {
      const result = await logOut();
      if (result?.error) {
        toast.error(result.error);
        setLoggingOut(false);
      } else {
        window.location.replace("/login");
      }
    } catch {
      toast.error("Unable to log out. Please try again.");
      setLoggingOut(false);
    }
  };

  return (
    <div className="flex flex-col p-1.5">
      <div className="mb-1 flex flex-col gap-0.5 border-b border-white/10 px-3 pb-2.5 pt-1.5">
        <span className="text-sm font-semibold text-foreground">
          {username ?? "Loading…"}
        </span>
      </div>

      <MenuItem
        icon={<PenLine className="h-4 w-4" />}
        label="Rename username"
        onClick={() => {
          haptics.tap();
          onClose();
          onRename();
        }}
      />
      <MenuItem
        icon={<Bell className="h-4 w-4" />}
        label="Notifications"
        onClick={() => {
          haptics.tap();
          onNotifications();
        }}
      />
      <MenuItem
        icon={<Database className="h-4 w-4" />}
        label="Data & calendar"
        onClick={() => {
          haptics.tap();
          onData();
        }}
      />
      <MenuItem
        icon={<LogOut className="h-4 w-4" />}
        label="Log out"
        danger
        onClick={handleLogout}
        disabled={loggingOut}
      />
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={disabled || undefined}
      role="menuitem"
      className={cn(
        "flex w-full items-center gap-2.5 rounded-field px-3 py-2.5 text-left text-sm transition-colors",
        danger ? "text-danger hover:bg-danger/10" : "text-foreground hover:bg-white/10",
        disabled && "cursor-wait opacity-60"
      )}
    >
      {icon}
      <span>{label}</span>
    </motion.button>
  );
}
