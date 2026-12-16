import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Large frosted panel used on desktop (tables, charts, side panels). */
export function Card({ className, ...rest }: ComponentProps<"section">) {
  return <section className={cn("rounded-[1.75rem] bg-white/70 p-5 shadow-card backdrop-blur-sm lg:p-6", className)} {...rest} />;
}

export function CardHeader({ title, action, className }: { title: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex items-center justify-between gap-3", className)}>
      <h2 className="text-lg font-semibold text-navy-900 lg:text-xl">{title}</h2>
      {action}
    </div>
  );
}
