import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { NO_STORE_HEADERS, sameOrigin } from "@/lib/notifications/validation";
import { isValidDateOnly, todayISO } from "@/lib/dates";
import { parseQuickCapture } from "@/lib/search";

const bodySchema = z.object({
  text: z.string().trim().min(1).max(500),
  todayISO: z
    .string()
    .refine(isValidDateOnly, "Expected a real calendar date")
    .optional(),
});

/** Authenticated quick-capture: parses a single line into a task and inserts it. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json(
      { error: "We couldn't process that request. Please try again." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await getVerifiedUser(supabase);
  if (userError || !user) {
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "We couldn't process that request. Please try again." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Type a task between 1 and 500 characters." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const today = parsed.data.todayISO ?? todayISO();
  const capture = parseQuickCapture(parsed.data.text, today);
  if (!capture.title.trim()) {
    return NextResponse.json(
      { error: "Type a task to add." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const payload = {
    user_id: user.id,
    title: capture.title.slice(0, 500),
    status: "To do" as const,
    priority: capture.priority ?? "Medium",
    due_date: capture.due_date ?? null,
    category: capture.category?.slice(0, 200) ?? null,
  };

  const { data, error } = await supabase
    .from("tasks")
    .insert(payload)
    .select("id, title, due_date, priority")
    .single();

  if (error || !data) {
    console.error("[quick-capture] insert failed:", error?.code);
    return NextResponse.json(
      { error: "Unable to add that task. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  revalidatePath("/");
  revalidatePath("/tasks");

  return NextResponse.json({ task: data }, { headers: NO_STORE_HEADERS });
}
