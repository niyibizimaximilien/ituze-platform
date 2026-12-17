/**
 * Tiny toast store (no dependency). Any client code can call `toast(...)`;
 * the <Toaster /> in the root layout shows them. Kept framework-free so the
 * rules (de-duplication, limit, timing) are unit tested.
 */
export type ToastTone = "success" | "error" | "info";
export type Toast = { id: number; tone: ToastTone; title: string; body?: string; duration: number };

type Listener = (toasts: Toast[]) => void;

export const MAX_TOASTS = 3;
const DEFAULT_MS: Record<ToastTone, number> = { success: 3500, info: 4000, error: 6500 };

export function createToastStore() {
  let toasts: Toast[] = [];
  let seq = 0;
  const listeners = new Set<Listener>();
  const emit = () => listeners.forEach((l) => l(toasts));

  function push(tone: ToastTone, title: string, opts: { body?: string; duration?: number } = {}) {
    // The same message twice in a row just refreshes the one on screen.
    const same = toasts.find((t) => t.tone === tone && t.title === title && t.body === opts.body);
    if (same) toasts = toasts.filter((t) => t !== same);
    const t: Toast = { id: ++seq, tone, title, body: opts.body, duration: opts.duration ?? DEFAULT_MS[tone] };
    toasts = [...toasts, t].slice(-MAX_TOASTS);
    emit();
    return t.id;
  }

  return {
    success: (title: string, opts?: { body?: string; duration?: number }) => push("success", title, opts),
    error: (title: string, opts?: { body?: string; duration?: number }) => push("error", title, opts),
    info: (title: string, opts?: { body?: string; duration?: number }) => push("info", title, opts),
    dismiss(id: number) {
      const before = toasts.length;
      toasts = toasts.filter((t) => t.id !== id);
      if (toasts.length !== before) emit();
    },
    get: () => toasts,
    subscribe(l: Listener) {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
  };
}

export const toast = createToastStore();
