"use client";
import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { useNav } from "@/state/store";

// Glowing floor path: a wide soft line under a bright animated dashed line. A route can span floors, so it is cut
// into runs of one level each; we draw the runs that belong to what you are looking at (outside = ground level).
export default function RouteLine() {
  const route = useNav((s) => s.route);
  const view = useNav((s) => s.view);
  const level = useNav((s) => s.level);
  const fh = useNav((s) => s.world?.floorHeightM.value ?? 4);
  const dash = useRef<{ material: { dashOffset: number } }[]>([]);
  useFrame((_, dt) => { for (const d of dash.current) if (d) d.material.dashOffset -= dt * 2; });
  const runs = useMemo(() => {
    if (!route) return [];
    const out: { level: number; pts: [number, number, number][] }[] = [];
    for (const p of route.points) {
      const last = out[out.length - 1];
      if (last && last.level === p.level) last.pts.push([p.x, 0, p.z]);
      else out.push({ level: p.level, pts: [[p.x, 0, p.z]] });
    }
    return out.filter((r) => r.pts.length > 1);
  }, [route]);
  const show = runs.filter((r) => (view === "inside" ? r.level === level : r.level <= 0));
  if (!show.length) return null;
  return (
    <group>
      {show.map((r, i) => {
        const y = Math.max(r.level, 0) * fh + (view === "inside" ? 0.45 : 0.25);
        const pts = r.pts.map(([x, , z]) => [x, y, z] as [number, number, number]);
        return (
          <group key={i}>
            <Line points={pts} color="#00e5ff" lineWidth={9} transparent opacity={0.28} />
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            <Line ref={((el: any) => { dash.current[i] = el; }) as any} points={pts} color="#e0fbff" lineWidth={3} dashed dashSize={1.2} gapSize={0.8} />
          </group>
        );
      })}
    </group>
  );
}
