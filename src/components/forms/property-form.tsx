"use client";

import { useActionState } from "react";
import { Building2, Coins, Home, MapPin, Map as MapIcon, Navigation } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { DISTRICTS } from "@/lib/rwanda";
import { Button } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextArea, TextInput } from "@/components/ui/form";
import { CoverPhotoPicker } from "./photo-picker";
import { StepperInput } from "./stepper-input";

type Values = Partial<Record<"name" | "address" | "district" | "sector" | "description" | "propertyTypeId" | "plannedUnits" | "rentMin" | "rentMax", string>>;

/** Add / Edit Property. Phone: mockup 2 field order. Desktop: photo panel beside a two-column form. */
export function PropertyForm({
  action, types, initial = {}, photoUrl, submitLabel,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  types: { id: string; name: string }[];
  initial?: Values;
  photoUrl?: string | null;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { ...initial, ...state.values } as Values;
  const err = state.fieldErrors ?? {};
  return (
    <form action={formAction} data-unsaved-guard className="lg:grid lg:grid-cols-[minmax(260px,340px)_1fr] lg:gap-8 lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
      <div className="lg:sticky lg:top-6 lg:self-start">
        <CoverPhotoPicker current={photoUrl} title="Upload Property Photo" caption="Add a cover image or property photo" error={err.photo} />
      </div>
      <div className="mt-6 space-y-5 lg:mt-0 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-5 lg:space-y-0">
        <FormError message={state.error} />
        <Field label="Property Name" error={err.name} className="lg:col-span-2">
          <TextInput icon={Building2} name="name" defaultValue={v.name} placeholder="e.g. Sunrise Apartments" invalid={!!err.name} required maxLength={120} />
        </Field>
        <Field label="Location" error={err.address} className="lg:col-span-2">
          <TextInput icon={MapPin} name="address" defaultValue={v.address} placeholder="e.g. KG 11 Ave, Kacyiru, Kigali" invalid={!!err.address} required maxLength={200} />
        </Field>
        <Field label="Number of Units" error={err.plannedUnits} hint="You'll set up each unit after saving.">
          <StepperInput name="plannedUnits" defaultValue={v.plannedUnits} placeholder="e.g. 10" min={1} invalid={!!err.plannedUnits} />
        </Field>
        <Field label="Monthly Rent Range (RWF)" error={err.rentMin ?? err.rentMax} >
          <span className="flex items-center gap-3">
            <TextInput icon={Coins} name="rentMin" inputMode="numeric" defaultValue={v.rentMin} placeholder="Min (e.g. 300,000)" className="flex-1" invalid={!!err.rentMin} />
            <span className="text-navy-700">–</span>
            <TextInput icon={Coins} name="rentMax" inputMode="numeric" defaultValue={v.rentMax} placeholder="Max (e.g. 800,000)" className="flex-1" invalid={!!err.rentMax} />
          </span>
        </Field>
        <Field label="Property Type" error={err.propertyTypeId}>
          <SelectInput icon={Home} name="propertyTypeId" defaultValue={v.propertyTypeId ?? ""} invalid={!!err.propertyTypeId}>
            <option value="">Select property type</option>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </SelectInput>
        </Field>
        <details className="group lg:col-span-2" open={!!(v.district || v.sector || v.description)}>
          <summary className="cursor-pointer list-none text-[15px] font-medium text-coral-600">
            <span className="group-open:hidden">+ Add district, sector and description</span>
            <span className="hidden group-open:inline">District, sector and description</span>
          </summary>
          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            <Field label="District" error={err.district}>
              <SelectInput icon={MapIcon} name="district" defaultValue={v.district ?? ""}>
                <option value="">Select district</option>
                {DISTRICTS.map((g) => (
                  <optgroup key={g.province} label={g.province}>
                    {g.districts.map((d) => <option key={d} value={d}>{d}</option>)}
                  </optgroup>
                ))}
              </SelectInput>
            </Field>
            <Field label="Sector" error={err.sector}>
              <TextInput icon={Navigation} name="sector" defaultValue={v.sector} placeholder="e.g. Kacyiru" maxLength={60} />
            </Field>
            <Field label="Description" error={err.description} className="lg:col-span-2">
              <TextArea name="description" defaultValue={v.description} placeholder="Amenities, parking, rules..." maxLength={1000} />
            </Field>
          </div>
        </details>
        <div className="pt-2 lg:col-span-2 lg:flex lg:justify-end">
          <Button size="lg" arrow pending={pending} className="lg:w-auto lg:px-10">{submitLabel}</Button>
        </div>
      </div>
    </form>
  );
}
