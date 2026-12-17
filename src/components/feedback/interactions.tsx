"use client";

import { useEffect, useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { toast } from "@/lib/toast";
import { DIRTY_ATTR, GUARD_ATTR, LEAVE_MESSAGE, hasDirtyForm, isLeavingClick } from "@/lib/unsaved";
import { Toaster } from "./toaster";

/**
 * App-wide interaction rules, mounted once in the root layout:
 * - a flagged field calms down as soon as you start fixing it;
 * - guarded forms warn before their edits are thrown away;
 * - an offline mode banner, and a toast when the connection is back.
 */
export function Interactions() {
  const online = useOnline();

  useEffect(() => {
    function onInput(e: Event) {
      const el = e.target as HTMLElement;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
      if (el.getAttribute("aria-invalid") === "true") el.setAttribute("data-edited", "");
      const form = el.form;
      if (form?.hasAttribute(GUARD_ATTR)) form.setAttribute(DIRTY_ATTR, "");
    }
    function onSubmit(e: Event) {
      const form = e.target as HTMLFormElement;
      form.removeAttribute(DIRTY_ATTR);
      form.querySelectorAll("[data-edited]").forEach((n) => n.removeAttribute("data-edited"));
    }
    function onClick(e: MouseEvent) {
      const a = (e.target as Element).closest?.("a") ?? null;
      if (!hasDirtyForm(document) || !isLeavingClick(e, a, location)) return;
      if (!window.confirm(LEAVE_MESSAGE)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      } else {
        document.querySelectorAll(`form[${DIRTY_ATTR}]`).forEach((f) => f.removeAttribute(DIRTY_ATTR));
      }
    }
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!hasDirtyForm(document)) return;
      e.preventDefault();
      e.returnValue = "";
    }
    document.addEventListener("input", onInput, true);
    document.addEventListener("change", onInput, true);
    document.addEventListener("submit", onSubmit, true);
    // window + capture runs before the progress bar and Next's own link handler.
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("change", onInput, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);

  return (
    <>
      {!online && (
        <div role="status" className="fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-[65] mx-auto flex max-w-md animate-slide-up items-center gap-3 rounded-2xl bg-navy-900 px-4 py-3 text-sm text-white shadow-[0_18px_40px_-16px_rgb(28_33_65/0.7)]">
          <WifiOff className="size-5 shrink-0 text-coral-400" aria-hidden />
          <span>You&apos;re offline. You can keep reading; saving will work again once you reconnect.</span>
        </div>
      )}
      <Toaster />
    </>
  );
}

function subscribeOnline(cb: () => void) {
  const up = () => { toast.success("Back online"); cb(); };
  window.addEventListener("online", up);
  window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", up); window.removeEventListener("offline", cb); };
}

function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}
