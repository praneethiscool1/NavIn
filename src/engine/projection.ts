// GPS <-> local metres. The campus is tiny (< 1 km), so treating the Earth as flat is accurate to centimetres.
// Origin = C1 main entrance. x = East, z = South (north is -z), matching Three.js (y up).
import type { World } from "./types";

export function latLonToLocal(world: World, lat: number, lon: number): [number, number] {
  const { origin, mPerDeg } = world;
  return [(lon - origin.lon) * mPerDeg.lon, -(lat - origin.lat) * mPerDeg.lat];
}
export function localToLatLon(world: World, x: number, z: number): [number, number] {
  const { origin, mPerDeg } = world;
  return [origin.lat - z / mPerDeg.lat, origin.lon + x / mPerDeg.lon];
}
