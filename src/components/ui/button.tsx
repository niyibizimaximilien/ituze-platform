import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "navy";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-coral-500 text-white hover:bg-coral-600 shadow-[0_10px_20px_-10px_rgb(253_87_95/0.8)]",
  secondary: "bg-lavender-100 text-navy-900 hover:bg-lavender-200",
  outline: "border border-coral-400 text-coral-600 bg-white/60 hover:bg-coral-50",
  ghost: "text-navy-900 hover:bg-lavender-100",
  navy: "bg-navy-900 text-white hover:bg-navy-800",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-sm rounded-xl gap-1.5",
  md: "h-11 px-5 text-[15px] rounded-2xl gap-2",
  lg: "h-14 px-6 text-lg rounded-full gap-2.5 w-full", // the full-width "Save Tenant →" button
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center font-medium transition-[color,background-color,box-shadow,transform] duration-150 motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500 disabled:opacity-60 disabled:pointer-events-none",
    variants[variant],
    sizes[size],
    className,
  );
}

type Common = { variant?: Variant; size?: Size; arrow?: boolean; icon?: ReactNode; className?: string; children: ReactNode };

/**
 * `pending` swaps the icon/arrow for a spinner and blocks double submits the
 * instant the button is pressed, so a slow server never feels like a dead click.
 */
export function Button({ variant, size, arrow, icon, className, children, pending, disabled, ...rest }: Common & { pending?: boolean } & ComponentProps<"button">) {
  return (
    <button
      className={buttonClass(variant, size, cn(pending && "cursor-wait disabled:opacity-90", className))}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...rest}
    >
      {pending ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
      {arrow && !pending && <ArrowRight className="size-5" aria-hidden />}
    </button>
  );
}

export function ButtonLink({ variant, size, arrow, icon, className, children, ...rest }: Common & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {icon}
      {children}
      {arrow && <ArrowRight className="size-5" aria-hidden />}
    </Link>
  );
}
