"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { toast, type Toast } from "@/lib/toast";

const icons = { success: CircleCheck, error: CircleAlert, info: Info };
const tones = {
  success: "text-[#5fd39a]",
  error: "text-coral-400",
  info: "text-lavender-400",
};

function ToastCard({ t }: { t: Toast }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(t.duration);
  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(() => toast.dismiss(t.id), left.current);
    return () => { clearTimeout(timer); left.current -= Date.now() - started; };
  }, [paused, t.id]);
  const Icon = icons[t.tone];
  return (
    <li
      role={t.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex w-full animate-slide-up items-center gap-3 rounded-2xl bg-navy-900 py-3 pl-4 pr-2 text-white shadow-[0_18px_40px_-16px_rgb(28_33_65/0.7)] lg:w-[380px]"
    >
      <Icon className={cn("size-5 shrink-0", tones[t.tone])} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium leading-snug">{t.title}</p>
        {t.body && <p className="mt-0.5 text-sm text-navy-100">{t.body}</p>}
      </div>
      <button type="button" onClick={() => toast.dismiss(t.id)} aria-label="Dismiss notification" className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-navy-100 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-coral-400">
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}

const empty: Toast[] = [];

/**
 * Bottom-centre on phones (above the tab bar), bottom-right on desktop.
 * Pauses while hovered or focused so nobody loses a message mid-read.
 */
export function Toaster() {
  const toasts = useSyncExternalStore(toast.subscribe, toast.get, () => empty);
  return (
    <ol
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:items-end"
    >
      {toasts.map((t) => <ToastCard key={t.id} t={t} />)}
    </ol>
  );
}
