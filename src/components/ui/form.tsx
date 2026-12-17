import type { ComponentProps } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Field with label above and a soft lavender pill input (Add Property / Record
 * Payment). The input carries a leading icon like the mockups.
 */
export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-2 block text-[17px] font-medium text-navy-900 lg:text-sm">{label}</span>
      {children}
      {hint && !error && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1.5 block text-sm text-danger-600" role="alert">{error}</span>}
    </label>
  );
}

export const fieldShell = "flex h-14 items-center gap-3 rounded-2xl bg-field px-4 text-navy-900 ring-coral-400 focus-within:ring-2 lg:h-12";

export function TextInput({ icon: Icon, className, invalid, ...rest }: ComponentProps<"input"> & { icon?: LucideIcon; invalid?: boolean }) {
  return (
    <span className={cn(fieldShell, invalid && "ring-2 ring-danger-600", className)}>
      {Icon && <Icon className="size-5 shrink-0 text-navy-700" strokeWidth={1.75} aria-hidden />}
      <input className="h-full w-full min-w-0 bg-transparent text-[17px] outline-none placeholder:text-muted lg:text-[15px]" aria-invalid={invalid || undefined} {...rest} />
    </span>
  );
}

export function SelectInput({ icon: Icon, className, invalid, children, ...rest }: ComponentProps<"select"> & { icon?: LucideIcon; invalid?: boolean }) {
  return (
    <span className={cn(fieldShell, "relative", invalid && "ring-2 ring-danger-600", className)}>
      {Icon && <Icon className="size-5 shrink-0 text-navy-700" strokeWidth={1.75} aria-hidden />}
      <select className="h-full w-full min-w-0 appearance-none bg-transparent pr-8 text-[17px] outline-none lg:text-[15px]" aria-invalid={invalid || undefined} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 size-5 text-navy-700" aria-hidden />
    </span>
  );
}

export function TextArea({ icon: Icon, className, ...rest }: ComponentProps<"textarea"> & { icon?: LucideIcon }) {
  return (
    <span className={cn("flex gap-3 rounded-2xl bg-field px-4 py-3.5 ring-coral-400 focus-within:ring-2", className)}>
      {Icon && <Icon className="mt-0.5 size-5 shrink-0 text-navy-700" strokeWidth={1.75} aria-hidden />}
      <textarea className="min-h-16 w-full resize-y bg-transparent text-[17px] outline-none placeholder:text-muted lg:text-[15px]" {...rest} />
    </span>
  );
}

/**
 * Tall row field from Add Tenant: icon, bold label and the input on the line
 * below, all inside one lavender pill.
 */
export function StackedInput({ icon: Icon, label, error, className, ...rest }: ComponentProps<"input"> & { icon: LucideIcon; label: string; error?: string }) {
  return (
    <div className={className}>
      <label className={cn("flex items-center gap-4 rounded-3xl bg-field px-5 py-3 ring-coral-400 focus-within:ring-2", error && "ring-2 ring-danger-600")}>
        <Icon className="size-6 shrink-0 text-navy-700" strokeWidth={1.6} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-medium text-navy-900">{label}</span>
          <input className="w-full bg-transparent text-[15px] text-navy-900 outline-none placeholder:text-muted" aria-invalid={!!error || undefined} {...rest} />
        </span>
      </label>
      {error && <p className="mt-1.5 px-2 text-sm text-danger-600" role="alert">{error}</p>}
    </div>
  );
}

/** StackedInput's select twin (Add Tenant "Assigned Unit"). */
export function StackedSelect({ icon: Icon, label, error, className, children, ...rest }: ComponentProps<"select"> & { icon: LucideIcon; label: string; error?: string }) {
  return (
    <div className={className}>
      <label className={cn("relative flex items-center gap-4 rounded-3xl bg-field px-5 py-3 ring-coral-400 focus-within:ring-2", error && "ring-2 ring-danger-600")}>
        <Icon className="size-6 shrink-0 text-navy-700" strokeWidth={1.6} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-medium text-navy-900">{label}</span>
          <select className="w-full appearance-none bg-transparent pr-8 text-[15px] text-navy-900 outline-none" aria-invalid={!!error || undefined} {...rest}>
            {children}
          </select>
        </span>
        <ChevronDown className="pointer-events-none absolute right-5 size-5 text-navy-700" aria-hidden />
      </label>
      {error && <p className="mt-1.5 px-2 text-sm text-danger-600" role="alert">{error}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="rounded-2xl bg-danger-50 px-4 py-3 text-sm text-danger-600" role="alert">{message}</p>;
}
