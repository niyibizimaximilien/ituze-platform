/** Server-rendered occupancy donut: no JS needed. */
export function OccupancyRing({ occupied, vacant, reserved, other }: { occupied: number; vacant: number; reserved: number; other: number }) {
  const total = occupied + vacant + reserved + other;
  const r = 52;
  const c = 2 * Math.PI * r;
  const parts = [
    { v: occupied, color: "#8b7cf6", label: "Occupied" },
    { v: vacant, color: "#fd7a80", label: "Vacant" },
    { v: reserved, color: "#d5d6f8", label: "Reserved" },
    { v: other, color: "#ffc98a", label: "Maintenance / inactive" },
  ];
  let offset = 0;
  const pct = total ? Math.round((occupied / total) * 100) : 0;
  return (
    <div className="flex items-center gap-6">
      <svg viewBox="0 0 140 140" className="size-40 shrink-0" role="img" aria-label={`${pct}% occupied`}>
        <g transform="rotate(-90 70 70)">
        <circle cx="70" cy="70" r={r} fill="none" stroke="#edeefe" strokeWidth="18" />
        {total > 0 &&
          parts.map((p) => {
            const len = (p.v / total) * c;
            const el = <circle key={p.label} cx="70" cy="70" r={r} fill="none" stroke={p.color} strokeWidth="18" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} />;
            offset += len;
            return el;
          })}
        </g>
        <text x="70" y="66" textAnchor="middle" className="fill-navy-900 text-[22px] font-semibold">{pct}%</text>
        <text x="70" y="86" textAnchor="middle" className="fill-muted text-[11px]">occupied</text>
      </svg>
      <ul className="space-y-2.5 text-sm">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2.5">
            <span className="size-3 rounded-full" style={{ background: p.color }} />
            <span className="w-36 text-navy-700">{p.label}</span>
            <span className="font-semibold text-navy-900">{p.v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
