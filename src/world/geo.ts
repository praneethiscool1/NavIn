import * as THREE from "three";
import type { XZ } from "@/engine/types";

/** Flat polygon (metres) extruded upward by `depth`. Mesh must use rotation [-PI/2,0,0]; see Campus.tsx for why. */
export function ringGeo(ring: XZ[], depth: number, scale = 1, about?: XZ) {
  const c = about ?? ring.reduce((a, p) => [a[0] + p[0] / ring.length, a[1] + p[1] / ring.length], [0, 0] as XZ);
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(c[0] + (x - c[0]) * scale, -(c[1] + (z - c[1]) * scale))));
  return new THREE.ExtrudeGeometry(shape, { depth: Math.max(depth, 0.02), bevelEnabled: false });
}

/** A vertical translucent "curtain" along a ring (walls you can see rooms through). */
export function curtainGeo(ring: XZ[], h: number) {
  const pos: number[] = [], idx: number[] = [];
  ring.forEach(([x, z], i) => { pos.push(x, 0, z, x, h, z); const j = (i + 1) % ring.length; const a = i * 2, b = j * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Deterministic pseudo-random numbers so trees land in the same places every run. */
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** Side length (m) of a room's block: from its published floor area, kept between 2.4 and 8 m. */
export const roomSide = (areaM2: number | null) => Math.min(8, Math.max(2.4, Math.sqrt(areaM2 ?? 20) * 0.7));

export interface Rect { x: number; z: number; hx: number; hz: number } // centre + half sizes, axis-aligned (metres)
export const WALL_T = 0.15, DOOR_W = 1.2, ROOM_H = 3.0;

/**
 * Wall segments of a room block: four walls, with a doorway cut in the wall that faces the corridor door node.
 * The doorway sits where the line from the room centre to its corridor node crosses the wall, so routes pass through it.
 * Room size and position are ESTIMATED (layout is generated), the door logic is real geometry.
 */
export function roomWalls(r: { x?: number; z?: number; doorX?: number; doorZ?: number; areaM2: number | null }): Rect[] {
  if (r.x === undefined || r.z === undefined) return [];
  const h = roomSide(r.areaM2) / 2, cx = r.x, cz = r.z, t = WALL_T / 2;
  const dx = (r.doorX ?? cx) - cx, dz = (r.doorZ ?? cz + 1) - cz;
  const alongX = Math.abs(dx) >= Math.abs(dz);                 // door is on a wall perpendicular to x
  const sign = alongX ? Math.sign(dx || 1) : Math.sign(dz || 1);
  const off = Math.max(-(h - 1), Math.min(h - 1, alongX ? (dz / (Math.abs(dx) || 1)) * h : (dx / (Math.abs(dz) || 1)) * h));
  const out: Rect[] = [];
  const g0 = off - DOOR_W / 2, g1 = off + DOOR_W / 2;
  // x walls (perpendicular to x axis) at cx +/- h spanning z; z walls at cz +/- h spanning x
  for (const sx of [-1, 1]) {
    if (alongX && sx === sign) { out.push({ x: cx + sx * h, z: cz + (-h + g0) / 2, hx: t, hz: (g0 + h) / 2 }, { x: cx + sx * h, z: cz + (g1 + h) / 2, hx: t, hz: (h - g1) / 2 }); }
    else out.push({ x: cx + sx * h, z: cz, hx: t, hz: h });
  }
  for (const sz of [-1, 1]) {
    if (!alongX && sz === sign) { out.push({ x: cx + (-h + g0) / 2, z: cz + sz * h, hx: (g0 + h) / 2, hz: t }, { x: cx + (g1 + h) / 2, z: cz + sz * h, hx: (h - g1) / 2, hz: t }); }
    else out.push({ x: cx, z: cz + sz * h, hx: h, hz: t });
  }
  return out.filter((q) => q.hx > 0.01 && q.hz > 0.01);
}
/** Door position (centre of the doorway) in world metres. */
export function roomDoor(r: Parameters<typeof roomWalls>[0]): { x: number; z: number } {
  const h = roomSide(r.areaM2) / 2, cx = r.x ?? 0, cz = r.z ?? 0;
  const dx = (r.doorX ?? cx) - cx, dz = (r.doorZ ?? cz + 1) - cz;
  const alongX = Math.abs(dx) >= Math.abs(dz);
  const sign = alongX ? Math.sign(dx || 1) : Math.sign(dz || 1);
  const off = Math.max(-(h - 1), Math.min(h - 1, alongX ? (dz / (Math.abs(dx) || 1)) * h : (dx / (Math.abs(dz) || 1)) * h));
  return alongX ? { x: cx + sign * h, z: cz + off } : { x: cx + off, z: cz + sign * h };
}

/** Desk + chair rows inside a classroom/lab (true furniture sizes: desk 1.2 x 0.6 m, 0.75 m high). Layout is a placeholder. */
export function furniture(side: number, cx: number, cz: number, max = 36) {
  const out: { x: number; z: number }[] = [];
  const m = 1.3, colStep = 1.5, rowStep = 1.35;
  for (let z = -side / 2 + m + 0.6; z <= side / 2 - m - 0.2 && out.length < max; z += rowStep)
    for (let x = -side / 2 + m + 0.6; x <= side / 2 - m && out.length < max; x += colStep) out.push({ x: cx + x, z: cz + z });
  return out;
}
