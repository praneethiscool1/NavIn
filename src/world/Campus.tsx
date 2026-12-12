"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { Edges, Line } from "@react-three/drei";
import type { Building, Entrance, PathWay, World } from "@/engine/types";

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

// Text label drawn into a small canvas and shown as a camera-facing sprite. (drei's <Html> overlay caused a
// React 19 dev-mode error, and a canvas sprite also keeps working offline with no font download.)
function Label({ text, y }: { text: string; y: number }) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 128; c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "#0b1b2b"; g.beginPath(); g.roundRect(4, 8, 120, 48, 12); g.fill();
    g.fillStyle = "#fff"; g.font = "bold 34px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, 64, 33);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, [text]);
  return (
    <sprite position={[0, y, 0]} scale={[6, 3, 1]}>
      <spriteMaterial map={tex} depthWrite={false} />
    </sprite>
  );
}

function Pin({ e }: { e: Entrance }) {
  const main = e.kind === "main";
  return (
    <group position={[e.x, 0, e.z]}>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.45, 0.45, 2.4, 16]} />
        <meshStandardMaterial color={main ? "#00c2ff" : "#ffb300"} emissive={main ? "#00c2ff" : "#ffb300"} emissiveIntensity={1.4} />
      </mesh>
      {e.ref && <Label text={e.ref} y={4.2} />}
    </group>
  );
}

export default function Campus({ world }: { world: World }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]}>
        <planeGeometry args={[1200, 1200]} />
        <meshStandardMaterial color="#dbe6d3" />
      </mesh>
      {world.buildings.map((b) => (
        <Extruded key={b.id} b={b} color={COLORS[b.role]} edge={b.role !== "prp-outline"} />
      ))}
      {world.paths.map((p) => <Path key={p.id} p={p} />)}
      {world.entrances.map((e) => <Pin key={e.id} e={e} />)}
    </group>
  );
}
