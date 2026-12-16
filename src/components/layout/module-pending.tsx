import type { LucideIcon } from "lucide-react";
import { Screen } from "./screen";
import { EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";

/** Shown for modules scheduled in a later build phase, so navigation never dead-ends. */
export function ModulePending({ title, subtitle, icon, phase }: { title: string; subtitle: string; icon: LucideIcon; phase: number }) {
  return (
    <Screen title={title} subtitle={subtitle}>
      <EmptyState
        icon={icon}
        title={`${title} arrives in Phase ${phase}`}
        body="This module is part of the build plan. Its data model is already in place, and the screens from your designs are next."
        action={<ButtonLink href="/dashboard" variant="secondary">Back to Dashboard</ButtonLink>}
      />
    </Screen>
  );
}
