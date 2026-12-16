import { Bell } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Notifications" };

export default async function Page() {
  await requireActor();
  return <ModulePending title="Notifications" subtitle="Your alerts and reminders." icon={Bell} phase={5} />;
}
