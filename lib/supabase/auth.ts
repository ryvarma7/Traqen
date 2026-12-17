import { cache } from "react";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type VerifiedUser = {
  id: string;
  user_metadata: Record<string, unknown>;
};

/**
 * Verified signed-in user without the Auth API round trip `getUser()` makes.
 *
 * `getClaims()` verifies the JWT locally against the cached JWKS (and falls
 * back to the Auth server for symmetric keys), returning `{ claims }` instead
 * of `{ user }`. This adapts that shape to the `{ data: { user }, error }`
 * contract the pages and `requireAuthData` already expect. Every database
 * read/write is still scoped by RLS to `auth.uid()`.
 */
export const getVerifiedUser = cache(async function getVerifiedUser(
  supabase: ServerClient
): Promise<{ data: { user: VerifiedUser | null }; error: unknown }> {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims as
    | { sub?: unknown; user_metadata?: unknown }
    | undefined;
  if (error || !claims || typeof claims.sub !== "string" || !claims.sub) {
    return { data: { user: null }, error: error ?? null };
  }
  const metadata = claims.user_metadata;
  return {
    data: {
      user: {
        id: claims.sub,
        user_metadata:
          metadata && typeof metadata === "object"
            ? (metadata as Record<string, unknown>)
            : {},
      },
    },
    error: null,
  };
});
