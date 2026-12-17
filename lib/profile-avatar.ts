/** Google profile photo URL from OAuth user metadata, or null.
 *  Only https URLs on googleusercontent.com (or its subdomains) are allowed:
 *  the URL is fetched server-side and is never trusted as an arbitrary host. */
export function googleAvatarUrl(
  metadata: Record<string, unknown> | null | undefined
): string | null {
  if (!metadata) return null;
  const source = metadata.picture ?? metadata.avatar_url;
  if (typeof source !== "string" || !source) return null;
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (host !== "googleusercontent.com" && !host.endsWith(".googleusercontent.com")) {
    return null;
  }
  return url.toString();
}
