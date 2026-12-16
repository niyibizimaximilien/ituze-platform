import { Search } from "lucide-react";
import { ModulePending } from "@/components/layout/module-pending";
import { requireActor } from "@/server/auth/current";

export const metadata = { title: "Search" };

export default async function Page() {
  await requireActor();
  return <ModulePending title="Search" subtitle="Find tenants, properties and payments." icon={Search} phase={2} />;
}
