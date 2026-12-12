// Shapes of the generated JSON in public/data. Produced by scripts/build-data.mjs.
export type Tag = "verified" | "derived" | "estimated" | "missing";
export type XZ = [number, number]; // local metres: x = East, z = South (north is -z)

export interface Building {
  id: string;
  role: "prp-outline" | "prp-body" | "prp-roof" | "annex" | "mgb" | "construction" | "other";
  name: string | null;
  areaM2: number;
  levels: number | null;
  baseM: number;   // height of the underside above ground (canopies float above head height)
  heightM: number; // thickness/height of the solid
  heightTag: Tag;
  ring: XZ[];
}
export interface PathWay { id: string; kind: "road" | "footway" | "steps"; name: string | null; tunnel: boolean; points: XZ[] }
export interface Entrance { id: string; ref: string | null; kind: string; lat: number; lon: number; x: number; z: number; addrFlats: string | null; pod: string | null }
export interface WingPod { podId: string; wing: string; color: string; ring: XZ[]; centroid: XZ; clip: XZ[]; clipCentroid: XZ; clipAreaM2: number }
export interface Level { index: number; label: string; name: string; tag: Tag }
export interface World {
  schemaVersion: number;
  origin: { lat: number; lon: number; name: string; osmNode: string; tag: Tag };
  mPerDeg: { lat: number; lon: number; tag: Tag };
  axisBearingDeg: { value: number; tag: Tag };
  floorHeightM: { value: number; tag: Tag };
  levels: Level[];
  buildings: Building[];
  paths: PathWay[];
  entrances: Entrance[];
  wings: WingPod[];
}
export interface Room {
  id: string; label: string; level: number; levelLabel: string;
  vitBlock: string | null; wing: string | null; podCandidates: string[]; wingTag: Tag;
  school: string | null; use: string | null;
  kind: "restroom" | "classroom" | "lab" | "cabin" | "cafeteria" | "electrical" | "hall" | "other";
  gender?: "F" | "M" | null; staff?: boolean;
  areaM2: number | null;
  dimsM: { length: number; breadth: number; tag: Tag } | null;
  flags: string[];
  // estimated placement from the generated floor layout (replaced by measured data later)
  x?: number; z?: number; doorX?: number; doorZ?: number; node?: string; podId?: string; posTag?: Tag;
}
