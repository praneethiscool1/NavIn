"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { pointInPolygon } from "@/engine/geometry";
import type { World } from "@/engine/types";
import { rng } from "./geo";

// VIT describes a landscaped approach, a shared green centre and planting along the facade. Tree positions are
// decorative (random but seeded), kept off buildings and walkways. Not survey data.
export default function Greenery({ world }: { world: World }) {
  const trees = useMemo(() => {
    const r = rng(7), out: { x: number; z: number; s: number; tone: number }[] = [];
    const solids = world.buildings.filter((b) => b.role !== "prp-roof").map((b) => b.ring);
    const segs: [number, number, number, number][] = [];
    for (const p of world.paths) for (let i = 0; i < p.points.length - 1; i++) segs.push([p.points[i][0], p.points[i][1], p.points[i + 1][0], p.points[i + 1][1]]);
    const nearPath = (x: number, z: number) => segs.some(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - (ax + t * dx), z - (az + t * dz)) < 3.2; });
    const nearBuilding = (x: number, z: number) => solids.some((ring) => pointInPolygon(x, z, ring) || ring.some(([px, pz]) => Math.hypot(px - x, pz - z) < 3));
    for (let i = 0; i < 2600 && out.length < 150; i++) {
      const x = (r() - 0.5) * 300, z = (r() - 0.5) * 300;
      if (nearBuilding(x, z) || nearPath(x, z)) continue;
      out.push({ x, z, s: 0.8 + r() * 0.9, tone: r() });
    }
    return out;
  }, [world]);
  const trunk = useMemo(() => new THREE.CylinderGeometry(0.18, 0.26, 2.2, 6), []);
  const crown = useMemo(() => new THREE.IcosahedronGeometry(1.6, 0), []);
  return (
    <group>
      {trees.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]} scale={t.s}>
          <mesh geometry={trunk} position={[0, 1.1, 0]}><meshStandardMaterial color="#7a5a3a" /></mesh>
          <mesh geometry={crown} position={[0, 3.2, 0]}><meshStandardMaterial color={t.tone > 0.5 ? "#4f9a4a" : "#6fb35a"} flatShading /></mesh>
        </group>
      ))}
    </group>
  );
}
