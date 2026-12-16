import { MessageSquare } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Messages" };

export default async function Page() {
  await requireActor("messages.use");
  return <ModulePending title="Messages" subtitle="Conversations with tenants." icon={MessageSquare} phase={5} />;
}
