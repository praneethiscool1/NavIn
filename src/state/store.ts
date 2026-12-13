import { create } from "zustand";
import type { Room, World } from "@/engine/types";
import { Graph, type GraphData, type Route } from "@/engine/graph";
import { pointInPolygon } from "@/engine/geometry";

// Things that change every frame (player position, camera angle) live in plain mutable objects, NOT React state,
// so 60 fps movement never triggers React re-renders.
export const player = { x: -2, y: 0, z: -8, yaw: 0, heading: 0 };
export const camera = { yaw: 0, pitch: 0.5, dist: 24, fpPitch: 0 };
export const input = { x: 0, y: 0 }; // virtual joystick, -1..1
export const gpsPos = { x: 0, z: 0, valid: false }; // latest smoothed GPS position in local metres

interface NavState {
  world: World | null;
  rooms: Room[];
  mode: "demo" | "gps";   // demo = free roam anywhere; gps = the character follows your phone
  level: number;          // selected floor index: -1 (B) .. 7
  view: "outside" | "inside"; // outside = whole building; inside = cut-away of the selected floor
  compass: boolean;       // phone compass drives the view direction
  camMode: "first" | "third"; // first = eyes at 1.65 m, real walking pace; third = GTA-style follow camera
  stepFree: boolean;      // route via lifts only
  selected: Room | null;
  graph: Graph | null;
  route: Route | null;
  routeSteps: string[];
  routeNote: string | null;       // explains partial answers ("no indoor map for this room yet")
  gps: { status: "idle" | "asking" | "ok" | "denied" | "unavailable" | "far"; accuracy: number | null; distM: number | null };
  teleport: { x: number; z: number; n: number } | null;
  setData: (world: World, rooms: Room[], graph: GraphData) => void;
  setMode: (m: "demo" | "gps") => void;
  setRoute: (r: Route | null, note?: string | null, steps?: string[]) => void;
  setGps: (g: Partial<NavState["gps"]>) => void;
  setLevel: (l: number) => void;
  setView: (v: "outside" | "inside") => void;
  setStepFree: (b: boolean) => void;
  setCamMode: (m: "first" | "third") => void;
  setCompass: (b: boolean) => void;
  select: (r: Room | null) => void;
  flyTo: (x: number, z: number) => void;
}
export const useNav = create<NavState>((set, get) => ({
  world: null, rooms: [], mode: "demo", level: 0, view: "outside", camMode: "first", compass: false, stepFree: false, selected: null, teleport: null,
  graph: null, route: null, routeNote: null, routeSteps: [], gps: { status: "idle", accuracy: null, distM: null },
  setData: (world, rooms, graph) => set({ world, rooms, graph: new Graph(graph) }),
  setMode: (mode) => set({ mode, gps: { status: mode === "gps" ? "asking" : "idle", accuracy: null, distM: null } }),
  setRoute: (route, routeNote = null, routeSteps = []) => set({ route, routeNote, routeSteps }),
  setGps: (g) => set((st) => ({ gps: { ...st.gps, ...g } })),
  setLevel: (level) => {
    // Picking a floor must always put you ON that floor. If you are outside the building (or far from any corridor on the
    // new floor, e.g. after switching from a wing that does not exist up there), move you to the nearest corridor point.
    const st = get(), body = st.world?.buildings.find((b) => b.role === "prp-body");
    let tp = st.teleport;
    if (st.graph && body) {
      const inBody = pointInPolygon(player.x, player.z, body.ring);
      let best: { x: number; z: number; d: number } | null = null;
      const doors = st.world!.entrances; // stay >8 m from entrance doors, or the walk-in portal flips you back outside
      for (const n of st.graph.nodes.values()) {
        if (!n.indoor || n.level !== level || n.kind === "stairs" || n.kind === "lift") continue;
        if (level === 0 && doors.some((e) => Math.hypot(e.x - n.x, e.z - n.z) < 8)) continue;
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        if (!best || d < best.d) best = { x: n.x, z: n.z, d };
      }
      if (best && (!inBody || st.view === "outside" || best.d > 10)) tp = { x: best.x, z: best.z, n: (st.teleport?.n ?? 0) + 1 };
    }
    set({ level, view: "inside", teleport: tp });
  },
  setView: (view) => set({ view }),
  setStepFree: (stepFree) => set({ stepFree }),
  setCamMode: (camMode) => set({ camMode }),
  setCompass: (compass) => set({ compass }),
  select: (selected) => set({ selected }),
  flyTo: (x, z) => set({ teleport: { x, z, n: (get().teleport?.n ?? 0) + 1 } }),
}));

// Debug handle for the browser console / automated screenshots (harmless in production).
if (typeof window !== "undefined") (window as unknown as { __navin: unknown }).__navin = { player, camera, input };
