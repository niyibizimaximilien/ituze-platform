/**
 * Unsaved-changes rule. Forms opt in with `data-unsaved-guard`. Typing marks
 * the form dirty; sending it clears the mark. Leaving the page (link click,
 * reload, closing the tab) while a guarded form is dirty asks first.
 */
export const GUARD_ATTR = "data-unsaved-guard";
export const DIRTY_ATTR = "data-dirty";
export const LEAVE_MESSAGE = "You have unsaved changes. Leave this page and lose them?";

export function hasDirtyForm(doc: Pick<Document, "querySelector">): boolean {
  return !!doc.querySelector(`form[${GUARD_ATTR}][${DIRTY_ATTR}]`);
}

/** Should this click be checked? Same-origin page change, plain left click, not a new tab. */
export function isLeavingClick(
  e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean },
  anchor: { href: string; target: string; hasAttribute(n: string): boolean } | null,
  here: { href: string; origin: string },
): boolean {
  if (!anchor || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  if (anchor.target === "_blank" || anchor.hasAttribute("download")) return false;
  const to = new URL(anchor.href, here.href);
  const from = new URL(here.href);
  if (to.origin !== here.origin) return true; // leaving the app altogether
  return to.pathname !== from.pathname || to.search !== from.search;
}
