"use client";

import { useActionState, useState } from "react";
import { BedDouble, Bath, Building2, Coins, DoorOpen, Hash, Layers, Ruler, Tag } from "lucide-react";
import { initialFormState, type FormState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Field, FormError, SelectInput, TextArea, TextInput } from "@/components/ui/form";
import { CoverPhotoPicker } from "./photo-picker";

export const UNIT_TYPES = ["Apartment", "Studio", "Room", "House", "Shop", "Office", "Warehouse", "Other"];
const STATUSES = [
  { value: "AVAILABLE", label: "Vacant (ready to rent)" },
  { value: "RESERVED", label: "Reserved" },
  { value: "UNDER_MAINTENANCE", label: "Under maintenance" },
  { value: "INACTIVE", label: "Inactive (not for rent)" },
];

type Values = Partial<Record<"propertyId" | "name" | "count" | "floor" | "section" | "unitType" | "bedrooms" | "bathrooms" | "sizeSqm" | "rentAmount" | "status" | "description", string>>;

export function UnitForm({
  action, properties, initial = {}, photoUrl, submitLabel, mode, occupied,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  properties?: { id: string; name: string; rentMin: number | null }[];
  initial?: Values;
  photoUrl?: string | null;
  submitLabel: string;
  mode: "create" | "edit";
  occupied?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const v = { status: "AVAILABLE", count: "1", ...initial, ...state.values } as Values;
  const err = state.fieldErrors ?? {};
  const [count, setCount] = useState(v.count ?? "1");
  const [name, setName] = useState(v.name ?? "");
  const many = Number(count) > 1;

  return (
    <form action={formAction} data-unsaved-guard className="lg:grid lg:grid-cols-[minmax(240px,320px)_1fr] lg:gap-8 lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
      <div className="lg:sticky lg:top-6 lg:self-start">
        <CoverPhotoPicker current={photoUrl} title="Upload Unit Photo" caption="Optional: a photo of the room or shop" error={err.photo} />
      </div>
      <div className="mt-6 space-y-5 lg:mt-0 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-5 lg:space-y-0">
        <FormError message={state.error} />
        {mode === "create" && properties && (
          <Field label="Property" error={err.propertyId} className="lg:col-span-2">
            <SelectInput icon={Building2} name="propertyId" defaultValue={v.propertyId ?? ""} invalid={!!err.propertyId} required>
              <option value="">Select property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SelectInput>
          </Field>
        )}
        <Field label={many ? "Name prefix" : "Unit Name / Number"} error={err.name} hint={many && name ? `Creates ${name}1 to ${name}${count}` : undefined}>
          <TextInput icon={DoorOpen} name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={many ? "e.g. A" : "e.g. A1"} invalid={!!err.name} required maxLength={40} />
        </Field>
        {mode === "create" ? (
          <Field label="How many units like this?" error={err.count} hint="Add a whole floor at once.">
            <TextInput icon={Hash} name="count" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))} invalid={!!err.count} />
          </Field>
        ) : (
          <Field label="Status" error={err.status} hint={occupied ? "Occupied while its lease is active." : undefined}>
            <SelectInput icon={Tag} name="status" defaultValue={v.status} disabled={occupied}>
              {occupied && <option value="AVAILABLE">Occupied</option>}
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </SelectInput>
            {occupied && <input type="hidden" name="status" value="AVAILABLE" />}
          </Field>
        )}
        <Field label="Monthly Rent (RWF)" error={err.rentAmount}>
          <TextInput icon={Coins} name="rentAmount" inputMode="numeric" defaultValue={v.rentAmount} placeholder="e.g. 450,000" invalid={!!err.rentAmount} required />
        </Field>
        <Field label="Unit Type" error={err.unitType}>
          <SelectInput icon={Tag} name="unitType" defaultValue={v.unitType ?? ""}>
            <option value="">Select type</option>
            {UNIT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </SelectInput>
        </Field>
        <Field label="Floor" error={err.floor}>
          <TextInput icon={Layers} name="floor" defaultValue={v.floor} placeholder="e.g. Floor 1" maxLength={40} />
        </Field>
        <Field label="Size (m²)" error={err.sizeSqm}>
          <TextInput icon={Ruler} name="sizeSqm" inputMode="decimal" defaultValue={v.sizeSqm} placeholder="e.g. 42" invalid={!!err.sizeSqm} />
        </Field>
        <Field label="Bedrooms" error={err.bedrooms}>
          <TextInput icon={BedDouble} name="bedrooms" inputMode="numeric" defaultValue={v.bedrooms} placeholder="e.g. 2" invalid={!!err.bedrooms} />
        </Field>
        <Field label="Bathrooms" error={err.bathrooms}>
          <TextInput icon={Bath} name="bathrooms" inputMode="numeric" defaultValue={v.bathrooms} placeholder="e.g. 1" invalid={!!err.bathrooms} />
        </Field>
        {mode === "create" && (
          <Field label="Status" error={err.status}>
            <SelectInput icon={Tag} name="status" defaultValue={v.status}>
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </SelectInput>
          </Field>
        )}
        <Field label="Block / Wing" error={err.section}>
          <TextInput icon={Building2} name="section" defaultValue={v.section} placeholder="Optional" maxLength={40} />
        </Field>
        <Field label="Description" error={err.description} className="lg:col-span-2">
          <TextArea name="description" defaultValue={v.description} placeholder="Finishes, furniture, meter numbers..." maxLength={1000} />
        </Field>
        <div className="pt-2 lg:col-span-2 lg:flex lg:justify-end">
          <Button size="lg" arrow pending={pending} className="lg:w-auto lg:px-10">{many ? `Add ${count} Units` : submitLabel}</Button>
        </div>
      </div>
    </form>
  );
}
