import type { Building, XZ } from "./types";

export function pointInPolygon(x: number, z: number, ring: XZ[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
/** True if a point at height y is inside the solid volume of any building. */
export function insideSolid(buildings: Building[], x: number, y: number, z: number): boolean {
  return buildings.some((b) => y >= b.baseM && y <= b.baseM + b.heightM && pointInPolygon(x, z, b.ring));
}
