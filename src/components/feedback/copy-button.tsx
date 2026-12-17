"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";

/**
 * Copy with a visible "it worked": the icon flips to a tick, the label to
 * "Copied", a toast confirms, and after two seconds it is ready again.
 */
export function CopyButton({ value, label = "Copy", copiedLabel = "Copied", toastTitle = "Copied to clipboard", className, iconClassName, hideLabel }: {
  value: string; label?: string; copiedLabel?: string; toastTitle?: string; className?: string; iconClassName?: string; hideLabel?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(toastTitle);
    } catch {
      toast.error("Couldn't copy", { body: "Your browser blocked it. Press and hold to copy instead." });
    }
  }

  return (
    <button type="button" onClick={copy} aria-label={hideLabel ? (copied ? copiedLabel : label) : undefined} className={cn("relative transition-transform motion-safe:active:scale-95", className)}>
      <span className="relative inline-flex size-4 shrink-0" aria-hidden>
        <Copy className={cn("absolute inset-0 size-4 transition-all duration-150", iconClassName, copied ? "scale-50 opacity-0" : "opacity-100")} />
        <Check className={cn("absolute inset-0 size-4 text-success-600 transition-all duration-150", iconClassName, copied ? "scale-100 opacity-100" : "scale-50 opacity-0")} />
      </span>
      {!hideLabel && <span aria-live="polite">{copied ? copiedLabel : label}</span>}
    </button>
  );
}
