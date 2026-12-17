/**
 * One-shot "it worked" flags that server actions add to the URL after a
 * redirect (?created=1, ?recorded=1 ...). Once the confirmation is on screen
 * they are taken off the address, so a refresh, a shared link or the back
 * button never repeats an old "Payment recorded".
 */
export const FLASH_PARAMS = [
  "created", "saved", "recorded", "verified", "rejected", "reversed", "approved", "voided",
  "renewed", "terminated", "archived", "deleted", "reset", "assigned", "updated", "photos",
  "logged", "added", "deactivated", "reactivated", "sent", "welcome", "done", "invited",
] as const;

/** The same URL without flash flags; null when there was nothing to strip. */
export function withoutFlashParams(href: string): string | null {
  const url = new URL(href, "http://x");
  let changed = false;
  for (const k of FLASH_PARAMS) {
    if (url.searchParams.has(k)) { url.searchParams.delete(k); changed = true; }
  }
  if (!changed) return null;
  const q = url.searchParams.toString();
  return `${url.pathname}${q ? `?${q}` : ""}${url.hash}`;
}
