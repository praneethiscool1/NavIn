import { create } from "zustand";
import type { Room, World } from "@/engine/types";

// Things that change every frame (player position, camera angle) live in plain mutable objects, NOT React state,
// so 60 fps movement never triggers React re-renders.
export const player = { x: -2, z: -8, yaw: 0, heading: 0 };
export const camera = { yaw: 0, pitch: 0.5, dist: 24 };
export const input = { x: 0, y: 0 }; // virtual joystick, -1..1

interface NavState {
  world: World | null;
  rooms: Room[];
  mode: "demo" | "gps";   // gps arrives in Phase 2; demo = free roam anywhere
  level: number;          // selected floor index: -1 (B) .. 7
  selected: Room | null;
  teleport: { x: number; z: number; n: number } | null;
  setData: (world: World, rooms: Room[]) => void;
  setLevel: (l: number) => void;
  select: (r: Room | null) => void;
  flyTo: (x: number, z: number) => void;
}
export const useNav = create<NavState>((set, get) => ({
  world: null, rooms: [], mode: "demo", level: 0, selected: null, teleport: null,
  setData: (world, rooms) => set({ world, rooms }),
  setLevel: (level) => set({ level }),
  select: (selected) => set({ selected }),
  flyTo: (x, z) => set({ teleport: { x, z, n: (get().teleport?.n ?? 0) + 1 } }),
}));

// Debug handle for the browser console / automated screenshots (harmless in production).
if (typeof window !== "undefined") (window as unknown as { __navin: unknown }).__navin = { player, camera, input };
