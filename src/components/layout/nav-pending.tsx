"use client";

import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

export type UnreadCounts = { unreadNotifications: number; unreadMessages: number };

/**
 * Remembers which nav item was just clicked so it can light up immediately,
 * before the next page has arrived. Clears itself once the URL changes.
 */
export function usePendingHref() {
  const pathname = usePathname();
  const [pending, setPending] = useState<string | null>(null);
  const [seen, setSeen] = useState(pathname);
  if (seen !== pathname) {
    setSeen(pathname);
    setPending(null);
  }
  // Safety net: if a navigation is abandoned, drop the highlight after a while.
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setPending(null), 15_000);
    return () => clearTimeout(t);
  }, [pending]);

  const isActive = (href: string) => {
    const path = pending ?? pathname;
    return path === href || path.startsWith(href + "/");
  };
  const onNavigate = (href: string) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (href !== pathname) setPending(href);
  };
  return { isActive, onNavigate };
}

/** Small spinner shown inside a link while its navigation is in flight (debounced by CSS so fast loads never flash it). */
export function LinkSpinner({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={cn(
        "link-spinner size-4 shrink-0 rounded-full border-2 border-current border-t-transparent",
        pending ? "is-pending" : "invisible",
        className,
      )}
    />
  );
}
