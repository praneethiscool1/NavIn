"use client";
import { useMemo } from "react";
import * as THREE from "three";
import type { Room, World } from "@/engine/types";
import { useNav } from "@/state/store";
import { curtainGeo, ringGeo, roomSide } from "./geo";
import Label from "./Label";

// Interior look (STYLE PLACEHOLDER until corridor/finish photos arrive): each wing's floor is tinted in its map colour
// (orange A/E, yellow C, green B/D/F), walls are translucent so rooms stay visible, and rooms are coloured by use.
const KIND_COLOR: Record<Room["kind"], string> = {
  restroom: "#4dd0e1", classroom: "#fff3d6", lab: "#d1c4e9", cabin: "#e6d5b8", cafeteria: "#ffcc80", electrical: "#b0bec5", hall: "#f8bbd0", other: "#e8eaed",
};

function lighten(hex: string, k: number) { const c = new THREE.Color(hex); c.lerp(new THREE.Color("#ffffff"), k); return "#" + c.getHexString(); }

export default function Interior({ world }: { world: World }) {
  const level = useNav((s) => s.level);
  const rooms = useNav((s) => s.rooms);
  const selected = useNav((s) => s.selected);
  const fp = useNav((s) => s.camMode === "first");
  const fh = world.floorHeightM.value;
  const y0 = level * fh;
  const pods = useMemo(() => world.wings.map((w) => ({ w, slab: ringGeo(w.clip, 0.3), ceil: ringGeo(w.clip, 0.25), wall: curtainGeo(w.clip, 3.3) })), [world]);
  const onLevel = useMemo(() => rooms.filter((r) => r.level === level && r.x !== undefined), [rooms, level]);
  const wingColor = (podId?: string) => world.wings.find((w) => w.podId === podId)?.color ?? "#9aa5b1";
  const showPods = level >= 0 ? pods : pods.filter((p) => p.w.podId === "C-MAIN");
  return (
    <group position={[0, y0, 0]}>
      {showPods.map(({ w, slab, wall, ceil }) => (
        <group key={w.podId}>
          <mesh geometry={slab} position={[0, -0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <meshStandardMaterial color={lighten(w.color, 0.62)} roughness={0.55} />
          </mesh>
          <mesh geometry={wall}><meshStandardMaterial color={fp ? lighten(w.color, 0.82) : w.color} transparent opacity={fp ? 0.97 : 0.16} side={THREE.DoubleSide} depthWrite={fp} /></mesh>
          {fp && <mesh geometry={ceil} position={[0, 3.3, 0]} rotation={[-Math.PI / 2, 0, 0]}><meshStandardMaterial color="#f7f5ef" roughness={0.9} /></mesh>}
          {!fp && <Label text={w.wing} y={5.2} scale={7} bg={w.color} />}
        </group>
      ))}
      {onLevel.map((r) => {
        const side = roomSide(r.areaM2);
        return (
          <group key={r.node ?? r.id} position={[r.x!, 0, r.z!]}>
            <mesh position={[0, fp ? 1.5 : 1.2, 0]}>
              <boxGeometry args={[side, fp ? 3 : 2.4, side]} />
              <meshStandardMaterial color={r.kind === "restroom" ? KIND_COLOR.restroom : lighten(wingColor(r.podId), r.kind === "classroom" ? 0.75 : 0.5)} transparent opacity={0.82} />
            </mesh>
            <mesh position={[0, fp ? 3.05 : 2.45, 0]} visible={!fp}>
              <boxGeometry args={[side, 0.12, side]} />
              <meshStandardMaterial color={KIND_COLOR[r.kind]} />
            </mesh>
            <Label text={r.kind === "restroom" ? (r.gender === "F" ? "WC F" : "WC M") : r.label.replace(/^PRP[-\s]?/, "")} y={fp ? 2.2 : 3.6} scale={fp ? 1.8 : 4.2} bg={r.kind === "restroom" ? "#00838f" : "#37474f"} />
          </group>
        );
      })}
      {/* stairs + lift cores (positions estimated) */}
      {showPods.map(({ w }) => (
        <group key={"core" + w.podId} position={[w.clipCentroid[0], 0, w.clipCentroid[1]]}>
          <mesh position={[0, 1.6, 0]}><boxGeometry args={[2.4, 3.2, 2.4]} /><meshStandardMaterial color="#455a64" transparent opacity={0.7} /></mesh>
          <Label text="Lift/Stairs" y={fp ? 2.7 : 4.4} scale={fp ? 2.4 : 5} bg="#455a64" />
        </group>
      ))}
      {selected && selected.level === level && selected.x !== undefined && (
        <mesh position={[selected.x, 5, selected.z!]}>
          <cylinderGeometry args={[0.5, 0.5, 10, 12]} />
          <meshStandardMaterial color="#ff4081" emissive="#ff4081" emissiveIntensity={1.6} transparent opacity={0.8} />
        </mesh>
      )}
    </group>
  );
}
