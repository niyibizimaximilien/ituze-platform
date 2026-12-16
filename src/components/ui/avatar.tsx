import Image from "next/image";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";

const palettes = ["bg-coral-100 text-coral-600", "bg-violet-50 text-violet-600", "bg-info-50 text-info-600", "bg-warning-50 text-warning-600", "bg-success-50 text-success-700", "bg-teal-50 text-teal-600"];

function paletteFor(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return palettes[h % palettes.length];
}

/** Rounded-square portrait as in the mockups; initials when there's no photo. */
export function Avatar({ name, src, size = 48, className, round }: { name: string; src?: string | null; size?: number; className?: string; round?: boolean }) {
  const shape = round ? "rounded-full" : size >= 64 ? "rounded-3xl" : "rounded-2xl";
  if (src) {
    return <Image src={src} unoptimized={src.startsWith("/files/")} alt={name} width={size} height={size} className={cn("shrink-0 object-cover", shape, className)} style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-label={name}
      className={cn("inline-flex shrink-0 items-center justify-center font-semibold", shape, paletteFor(name), className)}
      style={{ width: size, height: size, fontSize: Math.max(12, size * 0.36) }}
    >
      {initials(name)}
    </span>
  );
}
