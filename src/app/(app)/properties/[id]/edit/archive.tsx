"use client";

import { useActionState } from "react";
import { Archive } from "lucide-react";
import { initialFormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";
import { archivePropertyAction } from "../../actions";

export function ArchiveProperty({ id }: { id: string }) {
  const [state, action, pending] = useActionState(archivePropertyAction.bind(null, id), initialFormState);
  return (
    <form
      action={action}
      onSubmit={(e) => { if (!confirm("Archive this property? It will be hidden from lists, and its history is kept.")) e.preventDefault(); }}
      className="mt-8 rounded-3xl border border-danger-600/20 bg-danger-50/50 p-5 lg:flex lg:items-center lg:justify-between lg:gap-6"
    >
      <div>
        <p className="font-semibold text-navy-900">Archive property</p>
        <p className="text-sm text-muted">Hides it from lists and reports. Only possible when no lease is active.</p>
        <div className="mt-2"><FormError message={state.error} /></div>
      </div>
      <Button variant="outline" size="md" pending={pending} icon={<Archive className="size-4" />} className="mt-3 border-danger-600/40 text-danger-600 lg:mt-0">Archive</Button>
    </form>
  );
}
