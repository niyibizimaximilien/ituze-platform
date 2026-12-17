import Link from "next/link";
import { SearchX } from "lucide-react";
import { IconTile } from "@/components/ui/icon-tile";

/**
 * Shown when a link points at a record that doesn't exist, was removed, or
 * belongs to another organization. Deliberately the same message in every
 * case, so it never confirms that someone else's record exists.
 */
export function NotFoundCard({ home = "/dashboard", homeLabel = "Go to Dashboard" }: { home?: string; homeLabel?: string }) {
  return (
    <div className="flex min-h-[70dvh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-[2rem] bg-white/80 p-8 text-center shadow-card">
        <IconTile icon={SearchX} tone="coral" size="lg" className="mx-auto" />
        <h1 className="mt-4 text-2xl font-semibold text-navy-900">Page not found</h1>
        <p className="mt-2 text-muted">This page doesn&apos;t exist, or the record was removed. Check the link, or go back and pick it from the list.</p>
        <Link href={home} className="mt-6 inline-block rounded-2xl bg-lavender-100 px-5 py-2.5 font-medium text-navy-900">{homeLabel}</Link>
      </div>
    </div>
  );
}
