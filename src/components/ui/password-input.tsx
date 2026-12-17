"use client";

import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { Check, Eye, EyeOff, Lock, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { passwordChecks, passwordStrength } from "@/lib/password-rules";
import { fieldShell } from "./form";

type Props = Omit<ComponentProps<"input">, "type"> & {
  icon?: LucideIcon;
  invalid?: boolean;
  /** New-password fields: live policy checklist and a strength bar. */
  meter?: boolean;
  /** Confirm fields: name of the password field this one must match. */
  matches?: string;
};

const bar = ["bg-transparent", "bg-danger-600", "bg-warning-600", "bg-lavender-500", "bg-success-600"];

/**
 * Password field with a show/hide eye. The eye is a real button (keyboard and
 * screen-reader friendly), the field flips back to hidden when the form is
 * sent, and Caps Lock gets a quiet warning so a "wrong password" is less of a
 * mystery.
 */
export function PasswordInput({ icon: Icon = Lock, className, invalid, meter, matches, id, onKeyDown, onKeyUp, onChange, ...rest }: Props) {
  const autoId = useId();
  const inputId = id ?? `pw-${autoId}`;
  const ref = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [value, setValue] = useState(typeof rest.defaultValue === "string" ? rest.defaultValue : "");
  const [other, setOther] = useState("");

  // The eye button sits inside the field's <label>, which would make the
  // input's spoken name "Password Show password". Name it from the label's
  // own text instead (unless the caller named it).
  useEffect(() => {
    const el = ref.current;
    if (!el || el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby")) return;
    const text = el.labels?.[0]?.querySelector("span")?.textContent?.trim();
    if (text) el.setAttribute("aria-label", text);
  }, []);

  // Hide again on submit (nothing left on screen) and track the field to match.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onSubmit = () => setVisible(false);
    const read = () => {
      const el = matches ? form.elements.namedItem(matches) : null;
      setOther(el instanceof HTMLInputElement ? el.value : "");
    };
    const onReset = () => { setValue(""); setOther(""); };
    form.addEventListener("submit", onSubmit);
    form.addEventListener("reset", onReset);
    if (matches) { form.addEventListener("input", read); read(); }
    return () => {
      form.removeEventListener("submit", onSubmit);
      form.removeEventListener("reset", onReset);
      form.removeEventListener("input", read);
    };
  }, [matches]);

  const caps = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") setCapsLock(e.getModifierState("CapsLock"));
  };

  const toggle = () => {
    const el = ref.current;
    // Keep the caret where it was so typing can carry on.
    const pos = el ? [el.selectionStart, el.selectionEnd] : null;
    setVisible((v) => !v);
    requestAnimationFrame(() => {
      if (el && pos && document.activeElement === el && pos[0] !== null) el.setSelectionRange(pos[0], pos[1]);
    });
  };

  const strength = meter ? passwordStrength(value) : null;
  const checks = meter ? passwordChecks(value) : [];
  const matchState = matches && value ? (value === other ? "match" : other.startsWith(value) ? null : "mismatch") : null;

  return (
    <>
      <span className={cn(fieldShell, invalid && "ring-2 ring-danger-600", className)}>
        <Icon className="size-5 shrink-0 text-navy-700" strokeWidth={1.75} aria-hidden />
        <input
          ref={ref}
          id={inputId}
          type={visible ? "text" : "password"}
          className="h-full w-full min-w-0 bg-transparent text-[17px] outline-none placeholder:text-muted lg:text-[15px]"
          aria-invalid={invalid || undefined}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onKeyDown={(e) => { caps(e); onKeyDown?.(e); }}
          onKeyUp={(e) => { caps(e); onKeyUp?.(e); }}
          onBlur={() => setCapsLock(false)}
          onChange={(e) => { setValue(e.target.value); onChange?.(e); }}
          {...rest}
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={inputId}
          title={visible ? "Hide password" : "Show password"}
          className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-navy-700 transition-colors hover:bg-lavender-200 hover:text-navy-900 focus-visible:outline-2 focus-visible:outline-coral-500"
        >
          <span className="relative size-5">
            <Eye className={cn("absolute inset-0 size-5 transition-all duration-150 motion-reduce:transition-none", visible ? "scale-50 opacity-0" : "scale-100 opacity-100")} aria-hidden />
            <EyeOff className={cn("absolute inset-0 size-5 transition-all duration-150 motion-reduce:transition-none", visible ? "scale-100 opacity-100" : "scale-50 opacity-0")} aria-hidden />
          </span>
        </button>
      </span>
      {capsLock && (
        <span className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-warning-600 animate-fade-in" role="status">
          <TriangleAlert className="size-3.5" aria-hidden /> Caps Lock is on
        </span>
      )}
      {meter && (
        <span className="mt-2 block" data-testid="password-meter">
          <span className="flex items-center gap-2">
            <span className="grid flex-1 grid-cols-4 gap-1" aria-hidden>
              {[1, 2, 3, 4].map((i) => (
                <span key={i} className={cn("h-1.5 rounded-full bg-lavender-200 transition-colors duration-200", strength!.score >= i && bar[strength!.score])} />
              ))}
            </span>
            <span className="w-16 text-right text-xs font-medium text-muted" aria-live="polite">{strength!.label}</span>
          </span>
          <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            {checks.map((c) => (
              <span key={c.key} className={cn("inline-flex items-center gap-1 text-xs transition-colors", c.ok ? "text-success-700" : "text-muted")}>
                <span className={cn("inline-flex size-3.5 items-center justify-center rounded-full transition-all duration-200", c.ok ? "scale-100 bg-success-600 text-white" : "scale-90 bg-lavender-200")}>
                  {c.ok && <Check className="size-2.5" strokeWidth={3} aria-hidden />}
                </span>
                {c.label}<span className="sr-only">{c.ok ? " (done)" : " (needed)"}</span>
              </span>
            ))}
          </span>
        </span>
      )}
      {matchState && (
        <span className={cn("mt-1.5 flex items-center gap-1.5 text-xs font-medium animate-fade-in", matchState === "match" ? "text-success-700" : "text-danger-600")} role="status">
          {matchState === "match" ? <><Check className="size-3.5" aria-hidden /> Passwords match</> : "Passwords don't match yet"}
        </span>
      )}
    </>
  );
}
