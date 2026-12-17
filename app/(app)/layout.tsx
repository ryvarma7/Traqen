import { PageTransition } from "@/components/shell/page-transition";
import { AppProviders } from "@/components/shell/app-providers";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { readOwnProfile } from "@/lib/supabase/profile";
import { googleAvatarUrl } from "@/lib/profile-avatar";
import type { InitialProfile } from "@/lib/profile-store";

/**
 * Authenticated app shell. Mounted once per visit to the app so the sidebar,
 * mobile bars and NavLoader persist across navigations; only the route content
 * inside PageTransition animates, handed off by each page's RouteView.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  // Read the profile once here so ProfileProvider does not have to round-trip
  // /api/profile on entry; RLS scopes the read to auth.uid().
  const [userRes, profileRes] = await Promise.all([
    getVerifiedUser(supabase),
    readOwnProfile(supabase),
  ]);
  const user = userRes.data.user;
  let initialProfile: InitialProfile | null = null;
  if (user && profileRes && !profileRes.error && profileRes.data) {
    initialProfile = {
      username: profileRes.data.username ?? null,
      avatar: googleAvatarUrl(user.user_metadata) ? "/api/profile/avatar" : null,
    };
  }

  return (
    <AppProviders initialProfile={initialProfile}>
      <PageTransition>{children}</PageTransition>
    </AppProviders>
  );
}
