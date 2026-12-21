"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { OVERVIEW_SECTION_KEYS, sanitizeOverviewHalf, sanitizeOverviewOrder } from "@/lib/overview";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { readOwnProfile } from "@/lib/supabase/profile";

type ActionResult = { error?: string };

const sectionKeySchema = z.enum(OVERVIEW_SECTION_KEYS);

const overviewSchema = z.object({
  hidden: z.array(sectionKeySchema).max(OVERVIEW_SECTION_KEYS.length),
  order: z.array(sectionKeySchema).max(OVERVIEW_SECTION_KEYS.length),
  half: z.array(sectionKeySchema).max(OVERVIEW_SECTION_KEYS.length).optional(),
});

/**
 * Persist the hub's section visibility and order into `profiles.preferences`
 * without clobbering sibling keys (name_set, weekly_goal, notification prefs).
 */
export async function saveOverviewPreferences(input: {
  hidden: string[];
  order: string[];
  half?: string[];
}): Promise<ActionResult> {
  const parsed = overviewSchema.safeParse(input);
  if (!parsed.success) return { error: "Unable to save your overview layout." };

  const hidden = Array.from(new Set(parsed.data.hidden));
  const order = sanitizeOverviewOrder(parsed.data.order);
  // `half` is optional so an older client payload keeps the stored layout.
  const half =
    parsed.data.half === undefined ? undefined : sanitizeOverviewHalf(parsed.data.half);

  const supabase = await createClient();
  const {
    data: { user },
  } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };

  const profile = await readOwnProfile(supabase);
  if (profile.error || !profile.data) {
    return { error: "Unable to load your profile. Please try again." };
  }

  const current =
    profile.data.preferences && typeof profile.data.preferences === "object"
      ? (profile.data.preferences as Record<string, unknown>)
      : {};

  const { data, error } = await supabase
    .from("profiles")
    .update({
      preferences: {
        ...current,
        overview_hidden: hidden,
        overview_order: order,
        ...(half === undefined ? {} : { overview_half: half }),
      },
    })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "Unable to save your overview layout." };
  revalidatePath("/");
  return {};
}
