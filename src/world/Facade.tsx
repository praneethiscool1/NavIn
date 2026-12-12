"use client";
import { useMemo } from "react";
import type { World } from "@/engine/types";
import { ringGeo } from "./geo";

// PRP's exterior as documented: a light-coloured building with repeating glazed bands, projecting slab edges
// that shade the glass, and a roof. The wing colours (from the community map) tint each wing's roof cap so the
// hexagon reads from above. Band/slab sizes are ESTIMATED; photos on site will refine them.
export const FACADE = { wall: "#f3efe6", glass: "#4f86a3", slab: "#fbfaf6", bandStart: 0.9, bandH: 2.1, slabH: 0.4 };

export default function Facade({ world }: { world: World }) {
  const body = world.buildings.find((b) => b.role === "prp-body")!;
  const fh = world.floorHeightM.value;
  const levels = 8;
  const geos = useMemo(() => {
    const band = ringGeo(body.ring, FACADE.bandH, 1.007), slab = ringGeo(body.ring, FACADE.slabH, 1.012);
    const caps = world.wings.map((w) => ({ id: w.podId, color: w.color, geo: ringGeo(w.clip, 0.35) }));
    return { band, slab, caps };
  }, [body, world.wings]);
  const floors = Array.from({ length: levels }, (_, i) => i);
  return (
    <group>
      {floors.map((L) => (
        <group key={L}>
          <mesh geometry={geos.band} position={[0, L * fh + FACADE.bandStart, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <meshStandardMaterial color={FACADE.glass} roughness={0.15} metalness={0.5} />
          </mesh>
          <mesh geometry={geos.slab} position={[0, (L + 1) * fh - FACADE.slabH, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <meshStandardMaterial color={FACADE.slab} roughness={0.8} />
          </mesh>
        </group>
      ))}
      {geos.caps.map((c) => (
        <mesh key={c.id} geometry={c.geo} position={[0, levels * fh + 0.38, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <meshStandardMaterial color={c.color} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}
