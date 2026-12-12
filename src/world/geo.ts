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
