import { Building2 } from "lucide-react";
import { cn } from "@/lib/cn";

const tints = ["from-lavender-300 to-lavender-500", "from-coral-200 to-coral-400", "from-[#bcd2ff] to-[#7aa7ff]", "from-[#ffe0b8] to-[#ffb25c]", "from-[#c4ecd5] to-[#5cc48a]"];

function tintFor(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return tints[h % tints.length];
}

/** Property photo, or a coloured building tile when no photo was uploaded. */
/** Omit `size` to fill the box given by className (desktop cover banners). */
export function PropertyThumb({ name, src, size, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const icon = size ? size * 0.45 : 64;
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br text-white", !src && tintFor(name), className)} style={size ? { width: size, height: size } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={name} className="absolute inset-0 size-full object-cover" loading="lazy" /> : <Building2 style={{ width: icon, height: icon }} strokeWidth={1.25} aria-hidden />}
    </span>
  );
}
