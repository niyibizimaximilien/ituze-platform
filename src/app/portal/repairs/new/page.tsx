import { Wrench } from "lucide-react";
import { PortalScreen, Panel } from "@/components/portal/bits";
import { RepairForm } from "@/components/portal/forms";
import { EmptyState } from "@/components/ui/misc";
import { requireTenant } from "@/server/auth/current";
import { repairUnits } from "@/server/services/portal";
import { reportRepairAction } from "../../actions";

export const metadata = { title: "Report a Repair" };

export default async function NewRepairPage() {
  const ctx = await requireTenant();
  const units = await repairUnits(ctx);
  return (
    <PortalScreen title="Report a Repair" subtitle="Tell your manager what's wrong. Photos help the technician come prepared." back="/portal/repairs">
      {!units.length ? (
        <EmptyState icon={Wrench} title="No active lease" body="You can report repairs for the home you rent. Message your property manager if something needs fixing." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <Panel><RepairForm action={reportRepairAction} units={units} /></Panel>
          <Panel title="What happens next" className="hidden self-start lg:block">
            <ol className="space-y-3 text-sm text-muted">
              <li><span className="font-medium text-navy-900">1. Sent.</span> Your manager gets your request straight away.</li>
              <li><span className="font-medium text-navy-900">2. Approved.</span> They decide how to fix it.</li>
              <li><span className="font-medium text-navy-900">3. Technician.</span> Someone is assigned and comes to fix it.</li>
              <li><span className="font-medium text-navy-900">4. Done.</span> You get a notification at each step.</li>
            </ol>
            <p className="mt-4 rounded-2xl bg-danger-50 p-3 text-sm text-danger-600">For danger (fire, gas, electric shock), get to safety and call emergency services first.</p>
          </Panel>
        </div>
      )}
    </PortalScreen>
  );
}
