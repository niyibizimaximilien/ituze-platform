import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { PillTabs } from "@/components/ui/tabs";

export type SettingsTab = "general" | "notifications" | "payments" | "security";

/** Desktop tabs from mockup 24. "Users & Roles" opens Team & Roles. */
export function SettingsTabs({ active, team }: { active: SettingsTab; team: boolean }) {
  return (
    <PillTabs tone="coral" items={[
      { label: "General", href: "/settings", active: active === "general" },
      ...(team ? [{ label: "Users & Roles", href: "/team", active: false }] : []),
      { label: "Notifications", href: "/settings/notifications", active: active === "notifications" },
      { label: "Payments", href: "/settings/payments", active: active === "payments" },
      { label: "Security", href: "/settings/security", active: active === "security" },
    ]} />
  );
}

/** A row of the phone Settings list (mockup 16) / a link card on desktop. */
export function SettingsLink({ href, icon, tone, title, caption, card }: { href: string; icon: LucideIcon; tone: Tone; title: string; caption: string; card?: boolean }) {
  return (
    <Link href={href} className={card ? "flex items-center gap-4 rounded-3xl bg-white/75 p-5 shadow-card transition-opacity hover:opacity-90" : "flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-4 py-3.5 transition-opacity hover:opacity-90"}>
      <IconTile icon={icon} tone={tone} />
      <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold text-navy-900">{title}</span><span className="block text-sm text-muted">{caption}</span></span>
      <ChevronRight className="size-5 shrink-0 text-subtle" />
    </Link>
  );
}
