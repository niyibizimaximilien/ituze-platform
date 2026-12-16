"use client";

import { useState } from "react";
import { Layers, Minus, Plus } from "lucide-react";

/** Number field with the coral − / + pill from Add Property's "Number of Units". */
export function StepperInput({ name, defaultValue, placeholder, min = 0, max = 500, invalid }: { name: string; defaultValue?: string; placeholder?: string; min?: number; max?: number; invalid?: boolean }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const step = (d: number) => {
    const n = Number(value || 0) + d;
    setValue(String(Math.min(max, Math.max(min, n))));
  };
  return (
    <span className={`flex h-14 items-center gap-3 rounded-2xl bg-field pl-4 text-navy-900 ring-coral-400 focus-within:ring-2 lg:h-12 ${invalid ? "ring-2 ring-danger-600" : ""}`}>
      <Layers className="size-5 shrink-0 text-navy-700" strokeWidth={1.75} aria-hidden />
      <input
        name={name}
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
        placeholder={placeholder}
        className="h-full w-full min-w-0 bg-transparent text-[17px] outline-none placeholder:text-muted lg:text-[15px]"
        aria-invalid={invalid || undefined}
      />
      <span className="mr-1 flex h-11 shrink-0 items-center rounded-2xl bg-coral-100 text-coral-500 lg:h-10">
        <button type="button" onClick={() => step(-1)} className="px-3.5" aria-label="One fewer"><Minus className="size-5" /></button>
        <span className="h-6 w-px bg-coral-400/40" />
        <button type="button" onClick={() => step(1)} className="px-3.5" aria-label="One more"><Plus className="size-5" /></button>
      </span>
    </span>
  );
}
