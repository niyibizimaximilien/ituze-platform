"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

/**
 * Thin coral bar at the top of the screen that starts the moment an internal
 * link is clicked and finishes when the new page arrives, so a click never
 * feels ignored even on a slow connection.
 */
function Bar() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [progress, setProgress] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Finish on route change (adjusting state during render, not in an effect).
  const route = `${pathname}?${search}`;
  const [seenRoute, setSeenRoute] = useState(route);
  if (seenRoute !== route) {
    setSeenRoute(route);
    if (progress !== null) setProgress(100);
  }
  useEffect(() => {
    if (progress !== 100) return;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    const t = setTimeout(() => setProgress(null), 250);
    return () => clearTimeout(t);
  }, [progress]);

  // Start on internal link clicks.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      start();
    }
    function onSubmit(e: SubmitEvent) {
      const form = e.target as HTMLFormElement;
      // getAttribute: a field named "method" would shadow form.method.
      if ((form.getAttribute("method") || "get").toLowerCase() === "get") start();
    }
    function start() {
      setProgress(8);
      if (timer.current) clearInterval(timer.current);
      timer.current = setInterval(() => setProgress((p) => (p === null || p >= 90 ? p : p + (90 - p) * 0.12)), 120);
    }
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  if (progress === null) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]" role="progressbar" aria-label="Loading page" aria-valuenow={Math.round(progress)}>
      <div className="h-full bg-coral-500 shadow-[0_0_8px_rgb(253_87_95)] transition-[width] duration-200 ease-out" style={{ width: `${progress}%` }} />
    </div>
  );
}

export function NavProgress() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
