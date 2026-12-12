import type { Graph, Route } from "./graph";
import type { Room, World } from "./types";

export interface RestroomPick { wing: string; entranceRef: string; route: Route; rooms: Room[]; exact: false }

/**
 * Nearest restroom at WING level. We know which wing each restroom row belongs to (from the room tables + KML) and
 * where the wings' entrances are, but not yet where each restroom sits inside the building. So the answer is
 * "go to wing X via entrance Y"; exact corridor routing comes with the indoor captures.
 */
export function nearestRestroomWing(
  graph: Graph, world: World, rooms: Room[], from: { x: number; z: number }, level: number, gender: "F" | "M", includeStaff = false,
): RestroomPick | null {
  const byWing = new Map<string, Room[]>();
  for (const r of rooms) {
    if (r.kind !== "restroom" || r.level !== level || r.gender !== gender || !r.wing) continue;
    if (r.staff && !includeStaff) continue;
    (byWing.get(r.wing) ?? byWing.set(r.wing, []).get(r.wing)!).push(r);
  }
  const refsOf = (wing: string) => new Set(world.entrances.filter((e) => e.ref && e.pod && world.wings.find((w) => w.podId === e.pod)?.wing === wing).map((e) => e.ref!));
  let best: RestroomPick | null = null;
  for (const [wing, list] of byWing) {
    const refs = refsOf(wing); if (!refs.size) continue;
    const route = graph.routeFrom(from.x, from.z, 0, (n) => n.kind === "entrance" && !!n.ref && refs.has(n.ref));
    if (route && (!best || route.cost < best.route.cost)) best = { wing, entranceRef: route.target.ref!, route, rooms: list, exact: false };
  }
  return best;
}

/** Nearest restroom with an (estimated) position, any floor; stairs/lift penalties decide whether another floor is worth it. */
export function nearestRestroom(
  graph: Graph, from: { x: number; z: number }, level: number, indoor: boolean, gender: "F" | "M", opts: import("./graph").RouteOptions = {}, includeStaff = false,
): Route | null {
  return graph.routeFrom(from.x, from.z, level, (n) => n.kind === "restroom" && n.gender === gender && (includeStaff || !n.staff), { ...opts, startIndoor: indoor });
}
