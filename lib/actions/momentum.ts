"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { readOwnProfile } from "@/lib/supabase/profile";

type ActionResult = { error?: string };

const weeklyGoalSchema = z.number().int().min(0).max(50);

/**
 * Persist the hub's weekly application goal into `profiles.preferences`
 * without clobbering sibling keys (name_set, notification prefs, etc.).
 */
export async function saveWeeklyGoal(goal: number): Promise<ActionResult> {
  const parsed = weeklyGoalSchema.safeParse(goal);
  if (!parsed.success) return { error: "Weekly goal must be a whole number from 0 to 50." };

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
    .update({ preferences: { ...current, weekly_goal: parsed.data } })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "Unable to save your weekly goal." };
  revalidatePath("/");
  return {};
}
