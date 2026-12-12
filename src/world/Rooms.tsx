"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Room } from "@/engine/types";
import { ROOM_H, furniture, roomDoor, roomSide, roomWalls } from "./geo";
import Label from "./Label";

// One InstancedMesh per kind of object (walls, floors, desks, chairs): hundreds of boxes cost a handful of draw calls.
// All colours here are PLACEHOLDERS (labs: yellow chairs and light timber as seen in VIT's published lab photos).
function Inst({ items, color, args }: { items: { m: THREE.Matrix4; c?: string }[]; color: string; args: [number, number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = ref.current; if (!im) return;
    items.forEach((it, i) => { im.setMatrixAt(i, it.m); if (it.c) im.setColorAt(i, new THREE.Color(it.c)); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh key={items.length} ref={ref} args={[undefined, undefined, items.length]} frustumCulled={false}>
      <boxGeometry args={args} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </instancedMesh>
  );
}
const mat = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));

const FLOOR: Record<Room["kind"], string> = { restroom: "#b2ebf2", classroom: "#f3ead8", lab: "#e8e1f2", cabin: "#eadfc8", cafeteria: "#ffe0b2", electrical: "#cfd8dc", hall: "#f8d7e0", other: "#eceff1" };

export default function Rooms({ rooms, wallColor, selectedId }: { rooms: Room[]; wallColor: (r: Room) => string; selectedId?: string }) {
  const data = useMemo(() => {
    const walls: { m: THREE.Matrix4; c: string }[] = [], floors: { m: THREE.Matrix4; c: string }[] = [];
    const desks: { m: THREE.Matrix4 }[] = [], chairs: { m: THREE.Matrix4; c: string }[] = [];
    for (const r of rooms) {
      const s = roomSide(r.areaM2), wc = wallColor(r);
      for (const w of roomWalls(r)) walls.push({ m: mat(w.x, ROOM_H / 2, w.z, w.hx * 2, ROOM_H, w.hz * 2), c: wc });
      floors.push({ m: mat(r.x!, 0.03, r.z!, s, 0.06, s), c: FLOOR[r.kind] });
      if (r.kind === "classroom" || r.kind === "lab") {
        const chairColor = r.kind === "lab" ? "#e3b23c" : "#4a6fa5";
        for (const f of furniture(s, r.x!, r.z!)) { desks.push({ m: mat(f.x, 0.75, f.z, 1.2, 0.06, 0.6) }); chairs.push({ m: mat(f.x, 0.45, f.z + 0.65, 0.45, 0.45, 0.45), c: chairColor }); }
      }
    }
    return { walls, floors, desks, chairs };
  }, [rooms, wallColor]);
  return (
    <group>
      <Inst items={data.floors} color="#ffffff" args={[1, 1, 1]} />
      <Inst items={data.walls} color="#ffffff" args={[1, 1, 1]} />
      <Inst items={data.desks} color="#c9a66b" args={[1, 1, 1]} />
      <Inst items={data.chairs} color="#ffffff" args={[1, 1, 1]} />
      {rooms.map((r) => { const d = roomDoor(r); return (
        <group key={r.node ?? r.id} position={[d.x, 0, d.z]}>
          <Label text={r.kind === "restroom" ? (r.gender === "F" ? "WC F" : "WC M") : r.label.replace(/^PRP[-\s]?/, "")} y={2.45} scale={1.7} bg={r.kind === "restroom" ? "#00838f" : r.id === selectedId ? "#d81b60" : "#37474f"} />
        </group>
      ); })}
    </group>
  );
}
