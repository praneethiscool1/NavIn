"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { World } from "@/engine/types";
import Label from "./Label";
import { ringGeo } from "./geo";

// Exterior as seen in the reference photos (night entrance, daylight approach, concept render):
//  - warm-white walls with dark slate accent panels, horizontal bands of blue-tinted glass, white slab edges
//  - dark solar-panel roofs (the overhead image and render show panels + green terraces)
//  - a white flat-roofed entrance canopy on round white columns at the main entrance (C1)
//  - a white drum above the entrance with the round clock and a blue "PEARL RESEARCH PARK" sign
// Which wall faces are dark, the canopy size and the drum position are ESTIMATED from photos (no survey yet).
export const FACADE = { wall: "#f1eee6", slate: "#46505f", glass: "#6b97cf", slab: "#fbfaf6", roof: "#33415a", bandStart: 0.9, bandH: 2.1, slabH: 0.4 };

export default function Facade({ world }: { world: World }) {
  const body = world.buildings.find((b) => b.role === "prp-body")!;
  const fh = world.floorHeightM.value, levels = 8, top = levels * fh;
  const clock = useRef<THREE.Group>(null);
  const hour = useRef<THREE.Mesh>(null), minute = useRef<THREE.Mesh>(null);

  const geos = useMemo(() => {
    const band = ringGeo(body.ring, FACADE.bandH, 1.007), slab = ringGeo(body.ring, FACADE.slabH, 1.012);
    const roofs = world.wings.map((w) => ({ id: w.podId, geo: ringGeo(w.clip, 0.35) }));
    // dark slate panels: medium-length wall faces, every third one (stylised from the photos)
    const r = body.ring; let area = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; area += p[0] * q[1] - q[0] * p[1]; }
    const s = area < 0 ? 1 : -1; // outward normal sign for this ring's winding
    const panels: { x: number; z: number; len: number; rot: number }[] = [];
    let k = 0;
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length], dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz);
      if (len < 14 || len > 30) continue;
      if (k++ % 3 !== 0) continue;
      const nx = (-dz / len) * s, nz = (dx / len) * s;
      panels.push({ x: (p[0] + q[0]) / 2 + nx * 0.6, z: (p[1] + q[1]) / 2 + nz * 0.6, len: len * 0.94, rot: -Math.atan2(dz, dx) });
    }
    return { band, slab, roofs, panels };
  }, [body, world.wings]);

  // main-entrance canopy + clock drum, placed on the outward axis of C1
  const main = useMemo(() => {
    const c1 = world.entrances.find((e) => e.ref === "C1")!;
    const pod = world.wings.find((w) => w.podId === c1.pod)!;
    let ux = c1.x - pod.clipCentroid[0], uz = c1.z - pod.clipCentroid[1]; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; // outward (away from the wing)
    return { c1, ux, uz, rot: Math.atan2(ux, uz) };
  }, [world]);

  useFrame(() => { // real clock hands (local time)
    const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + m / 60;
    if (minute.current) minute.current.rotation.z = -(m / 60) * Math.PI * 2;
    if (hour.current) hour.current.rotation.z = -(h / 12) * Math.PI * 2;
  });

  const floors = Array.from({ length: levels }, (_, i) => i);
  const cols = Array.from({ length: 9 }, (_, i) => -13 + i * 3.25);
  return (
    <group>
      {floors.map((L) => (
        <group key={L}>
          <mesh geometry={geos.band} position={[0, L * fh + FACADE.bandStart, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <meshStandardMaterial color={FACADE.glass} roughness={0.12} metalness={0.35} />
          </mesh>
          <mesh geometry={geos.slab} position={[0, (L + 1) * fh - FACADE.slabH, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <meshStandardMaterial color={FACADE.slab} roughness={0.8} />
          </mesh>
        </group>
      ))}
      {geos.panels.map((p, i) => (
        <mesh key={i} position={[p.x, top / 2, p.z]} rotation={[0, p.rot, 0]}>
          <boxGeometry args={[p.len, top, 0.8]} /><meshStandardMaterial color={FACADE.slate} roughness={0.7} />
        </mesh>
      ))}
      {geos.roofs.map((c) => (
        <mesh key={c.id} geometry={c.geo} position={[0, top + 0.38, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <meshStandardMaterial color={FACADE.roof} roughness={0.35} metalness={0.4} />
        </mesh>
      ))}

      {/* red-brick paving of the central promenade and a light-grey apron in front of C1 (extent estimated) */}
      <group position={[main.c1.x, 0, main.c1.z]} rotation={[0, main.rot, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 22]}><planeGeometry args={[34, 30]} /><meshStandardMaterial color="#a8553f" roughness={0.95} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 5]}><planeGeometry args={[34, 9]} /><meshStandardMaterial color="#cfcfd0" roughness={0.9} /></mesh>
      </group>

      {/* entrance canopy: flat white slab on two rows of round white columns */}
      <group position={[main.c1.x, 0, main.c1.z]} rotation={[0, main.rot, 0]}>
        <mesh position={[0, 7.4, 6]}><boxGeometry args={[30, 0.6, 12]} /><meshStandardMaterial color="#fbfaf6" /></mesh>
        {cols.map((x) => [0, 1].map((row) => (
          <mesh key={x + "-" + row} position={[x, 3.6, row ? 11 : 4]}><cylinderGeometry args={[0.38, 0.38, 7.2, 14]} /><meshStandardMaterial color="#fbfaf6" /></mesh>
        )))}
      </group>

      {/* central drum with clock and sign, set back from the front on the C1 axis (position estimated) */}
      <group position={[main.c1.x - main.ux * 16, 0, main.c1.z - main.uz * 16]} rotation={[0, main.rot, 0]}>
        <mesh position={[0, top + 3, 0]}><cylinderGeometry args={[11, 11, 12, 8]} /><meshStandardMaterial color="#f7f5ef" /></mesh>
        <group ref={clock} position={[0, top + 4, 11.2]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[3.6, 3.6, 0.4, 40]} /><meshStandardMaterial color="#e9eaee" /></mesh>
          <mesh position={[0, 0, 0.21]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[3.2, 3.2, 0.1, 40]} /><meshStandardMaterial color="#3b4658" /></mesh>
          <mesh ref={hour} position={[0, 0, 0.3]}><boxGeometry args={[0.28, 1.9, 0.08]} /><meshStandardMaterial color="#fff" /></mesh>
          <mesh ref={minute} position={[0, 0, 0.36]}><boxGeometry args={[0.2, 2.8, 0.08]} /><meshStandardMaterial color="#fff" /></mesh>
        </group>
        <group position={[0, top + 9, 11.2]}><Label text="PEARL RESEARCH PARK" y={0} scale={16} bg="#1e4fa0" /></group>
      </group>
    </group>
  );
}
