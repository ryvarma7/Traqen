import { z } from "zod";

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().startsWith("https://").max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(256),
  }),
  platform: z.enum(["web", "twa"]).optional(),
  userAgent: z.string().max(500).optional(),
});

export const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
});

/** True only when the request carries an Origin header matching its own URL. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" } as const;
