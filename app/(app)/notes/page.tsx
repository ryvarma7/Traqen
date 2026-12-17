import { redirect } from "next/navigation";
import { NotesView } from "@/components/notes/notes-view";
import { RouteView } from "@/components/shell/route-view";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { requireAuthData, requireQueryData } from "@/lib/supabase/query";

export const dynamic = "force-dynamic";
export const maxDuration = 240;

export default async function NotesPage() {
  const supabase = await createClient();

  // Auth check runs in parallel with the read; RLS scopes rows to auth.uid().
  const [userRes, notesRes] = await Promise.all([
    getVerifiedUser(supabase),
    supabase
      .from("notes")
      .select("id, title, content, color, pinned, private, updated_at")
      .order("updated_at", { ascending: false }),
  ]);

  const auth = requireAuthData(userRes, "notes auth");
  if (!auth.user) redirect("/login");

  return (
    <RouteView>
      <NotesView notes={requireQueryData(notesRes, "notes")} />
    </RouteView>
  );
}
