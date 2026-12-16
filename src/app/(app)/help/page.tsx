import { CircleHelp } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Help" };

export default async function Page() {
  await requireActor();
  return <ModulePending title="Help" subtitle="Guides and support." icon={CircleHelp} phase={6} />;
}
