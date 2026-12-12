"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { Edges, Line } from "@react-three/drei";
import type { Building, Entrance, PathWay, World } from "@/engine/types";
import { useNav } from "@/state/store";
import Label from "./Label";
import Interior from "./Interior";
import Greenery from "./Greenery";
import Facade from "./Facade";

// Shape lives in the XY plane and extrudes along +Z. Rotating the mesh by -90deg about X lays it flat:
// shape (sx, sy) -> world (x = sx, z = -sy), extrusion depth -> world y (up). So we feed the shape (x, -z).
function Extruded({ b, color, edge = true }: { b: Building; color: string; edge?: boolean }) {
  const glass = b.role === "prp-roof"; // canopies are see-through so the character stays visible beneath them
  const geo = useMemo(() => {
    const shape = new THREE.Shape(b.ring.map(([x, z]) => new THREE.Vector2(x, -z)));
    return new THREE.ExtrudeGeometry(shape, { depth: Math.max(b.heightM, 0.05), bevelEnabled: false });
  }, [b]);
  return (
    <mesh geometry={geo} position={[0, b.baseM, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <meshStandardMaterial color={color} roughness={0.9} transparent={glass} opacity={glass ? 0.3 : 1} depthWrite={!glass} />
      {edge && <Edges color="#8a8f94" threshold={20} />}
    </mesh>
  );
}

const COLORS: Record<Building["role"], string> = {
  "prp-outline": "#c9ccd1", "prp-body": "#f1ede4", "prp-roof": "#b8c4cc",
  annex: "#e4e0d6", mgb: "#e8e2d4", construction: "#d9d4c4", other: "#dcd8cc",
};

function Path({ p }: { p: PathWay }) {
  if (p.points.length < 2) return null;
  const pts = p.points.map(([x, z]) => [x, p.tunnel ? 0.02 : 0.08, z] as [number, number, number]);
  const color = p.kind === "road" ? "#a7a9ab" : p.kind === "steps" ? "#e0a050" : "#c4b9a0";
  return <Line points={pts} color={color} lineWidth={p.kind === "road" ? 3 : 2} dashed={p.tunnel} dashSize={1} gapSize={0.8} />;
}

function Pin({ e }: { e: Entrance }) {
  const main = e.kind === "main";
  return (
    <group position={[e.x, 0, e.z]}>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.45, 0.45, 2.4, 16]} />
        <meshStandardMaterial color={main ? "#00c2ff" : "#ffb300"} emissive={main ? "#00c2ff" : "#ffb300"} emissiveIntensity={1.4} />
      </mesh>
      {e.ref && <Label text={e.ref} y={4.2} scale={6.4} />}
    </group>
  );
}

export default function Campus({ world }: { world: World }) {
  const view = useNav((s) => s.view);
  const level = useNav((s) => s.level);
  const inside = view === "inside";
  const fh = world.floorHeightM.value;
  const cutY = inside ? Math.max(level, 0) * fh : null; // in the cut-away, the body is only drawn up to the chosen floor
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} visible={!(inside && level < 0)}>
        <planeGeometry args={[1200, 1200]} />
        <meshStandardMaterial color="#cfe3bd" />
      </mesh>
      {world.buildings.map((b) => {
        if (inside && b.role === "prp-roof") return null; // canopies would hide the floor
        if (b.role === "prp-body") {
          if (inside && level <= 0) return null;           // ground / lower floors: nothing underneath to draw
          return <Extruded key={b.id} b={cutY !== null ? { ...b, heightM: cutY } : b} color={COLORS[b.role]} />;
        }
        return <Extruded key={b.id} b={b} color={COLORS[b.role]} edge={b.role !== "prp-outline"} />;
      })}
      {!inside && <Facade world={world} />}
      {inside && <Interior world={world} />}
      <Greenery world={world} />
      {world.paths.map((p) => <Path key={p.id} p={p} />)}
      {world.entrances.map((e) => <Pin key={e.id} e={e} />)}
    </group>
  );
}
