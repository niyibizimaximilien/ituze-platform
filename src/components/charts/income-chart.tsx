"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatRWF } from "@/lib/format";

type Point = { label: string; expected: number; collected: number };

/** Expected vs collected rent per month (desktop "Monthly Revenue" style). */
export function IncomeChart({ data }: { data: Point[] }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Expected and collected rent for the last six months">
      <ResponsiveContainer>
        <BarChart data={data} barGap={6} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e3e4fb" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#6b6f8e", fontSize: 12 }} />
          <YAxis tickFormatter={formatCompact} tickLine={false} axisLine={false} tick={{ fill: "#6b6f8e", fontSize: 12 }} width={48} />
          <Tooltip
            cursor={{ fill: "rgba(174,160,253,0.12)" }}
            formatter={(v, name) => [formatRWF(Number(v)), name === "expected" ? "Expected" : "Collected"]}
            contentStyle={{ borderRadius: 16, border: "none", boxShadow: "0 8px 24px -12px rgba(28,33,65,.25)" }}
          />
          <Bar dataKey="expected" fill="#aea0fd" radius={[6, 6, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          <Bar dataKey="collected" fill="#fd7a80" radius={[6, 6, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
