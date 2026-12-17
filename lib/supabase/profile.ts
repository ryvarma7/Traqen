import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Recover an authenticated account whose first-login provisioning failed. */
export const readProfile = cache(async function readProfile(
  supabase: SupabaseClient,
  userId: string
) {
  const read = () => supabase.from("profiles")
    .select("username, preferences").eq("id", userId).maybeSingle();

  const result = await read();
  if (result.error || result.data) return result;

  const { error } = await supabase.rpc("ensure_profile");
  if (error) return { data: null, error };
  return read();
});

/** Same as readProfile, but lets RLS scope the row to auth.uid() so the
 *  call does not need the user id first — it can run in the page's parallel
 *  read batch instead of after the auth check. */
export const readOwnProfile = cache(async function readOwnProfile(
  supabase: SupabaseClient
) {
  const read = () => supabase.from("profiles")
    .select("username, preferences").maybeSingle();

  const result = await read();
  if (result.error || result.data) return result;

  const { error } = await supabase.rpc("ensure_profile");
  if (error) return { data: null, error };
  return read();
});
