import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { googleAvatarUrl } from "@/lib/profile-avatar";

const NO_STORE = { "Cache-Control": "private, no-store" };
const MAX_BYTES = 512 * 1024;

/** Proxies the signed-in user's Google profile photo. The CSP only allows
 *  same-origin images, and the Google URL must never reach client markup. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await getVerifiedUser(supabase);
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  }

  const avatarUrl = googleAvatarUrl(
    (user.user_metadata as Record<string, unknown> | null) ?? null
  );
  if (!avatarUrl) {
    return new NextResponse(null, { status: 404, headers: NO_STORE });
  }

  let upstream: Response;
  try {
    upstream = await fetch(avatarUrl, {
      headers: { Accept: "image/*" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
  } catch {
    return new NextResponse(null, { status: 502, headers: NO_STORE });
  }
  const contentType = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !contentType.toLowerCase().startsWith("image/")) {
    return new NextResponse(null, { status: 502, headers: NO_STORE });
  }
  const buffer = await upstream.arrayBuffer();
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_BYTES) {
    return new NextResponse(null, { status: 502, headers: NO_STORE });
  }

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
