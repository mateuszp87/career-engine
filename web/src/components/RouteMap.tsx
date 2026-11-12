// A small transit-style map: one line per career path, with the paths next to it as transfer stops.
// Pure SVG, server or client. The lines draw in once on load (and not at all with reduced motion).
import { colorOf, type PathInfo } from "@/lib/lines";

// Short labels so stops never collide: "Business Development & Partnerships" -> "Business Development"
const short = (n: string, max: number) => {
  let t = n.replace(/ \/ .*$/, "");
  if (t.length > max) t = t.split(/ & | and |, /)[0];
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
};

export interface Route {
  id: string;
  open: number;
  transfers: string[];
}

export default function RouteMap({ routes, info, compact = false }: { routes: Route[]; info: PathInfo; compact?: boolean }) {
  const rows = routes.slice(0, compact ? 4 : 5);
  const rowH = compact ? 46 : 58;
  const W = 780, x0 = 18, x1 = 500;
  const H = rows.length * rowH + 14;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Your career paths drawn as lines, with nearby paths as transfer stops">
      {rows.map((r, i) => {
        const y = 22 + i * rowH;
        const c = colorOf(info[r.id]?.family);
        const stops = r.transfers.slice(0, 3);
        const len = x1 - x0 + 40;
        return (
          <g key={r.id}>
            <path d={`M${x0} ${y} H${x1 - 20} q20 0 20 ${i % 2 ? -12 : 12}`} stroke={c} strokeWidth={compact ? 6 : 8} strokeLinecap="round" fill="none"
              className="route-line" style={{ ["--len" as string]: len, animationDelay: `${i * 120}ms` }} />
            {stops.map((s, k) => {
              const sx = x0 + 105 + k * 128;
              return (
                <g key={s}>
                  <circle cx={sx} cy={y} r={compact ? 6 : 7.5} fill="var(--card)" stroke={c} strokeWidth="3" />
                  <text x={sx} y={y + (compact ? 19 : 23)} textAnchor="middle" fontSize={compact ? 10.5 : 11.5} fill="var(--muted)">
                    {short(info[s]?.name ?? s, 19)}
                  </text>
                </g>
              );
            })}
            <circle cx={x0} cy={y} r={compact ? 8 : 10} fill={c} />
            <text x={x1 + 34} y={y - 2} fontSize={compact ? 14 : 16} fontWeight="650" fill="var(--ink)" style={{ fontFamily: "var(--font-display)" }}>
              {short(info[r.id]?.name ?? r.id, 24)}
            </text>
            <text x={x1 + 34} y={y + 15} fontSize="12" fill="var(--muted)">{r.open.toLocaleString()} open now</text>
          </g>
        );
      })}
    </svg>
  );
}
