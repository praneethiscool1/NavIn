import { describeRoute, type Route, type RouteOptions } from "@/engine/graph";
import { nearestRestroom } from "@/engine/restroom";
import type { Room } from "@/engine/types";
import { player, useNav } from "./store";

function start() {
  const st = useNav.getState();
  const indoor = st.view === "inside";
  const opts: RouteOptions = { accessibleOnly: st.stepFree, startIndoor: indoor };
  return { x: player.x, z: player.z, level: indoor ? st.level : 0, indoor, opts };
}

function finish(route: Route | null, ok: string, none: string) {
  const st = useNav.getState();
  if (!route) { st.setRoute(null, none); return; }
  const lbl = (l: number) => st.world?.levels.find((v) => v.index === l)?.label ?? String(l);
  const steps = st.graph ? describeRoute(st.graph, route, lbl) : [];
  st.setRoute(route, ok, steps);
}

/** Route from where the character stands to a room (any floor). Positions inside are ESTIMATED until measured. */
export function routeToRoom(r: Room) {
  const { graph } = useNav.getState();
  if (!graph || !r.node) { useNav.getState().setRoute(null, "This room has no map position yet."); return; }
  const s = start();
  finish(graph.routeFrom(s.x, s.z, s.level, (n) => n.id === r.node, s.opts), "Room positions inside are estimated until the building is measured.", "No walkable route found" + (useNav.getState().stepFree ? " (step-free mode on: no lift connection?)" : "") + ".");
}

export function routeToNearestRestroom(gender: "F" | "M") {
  const { graph } = useNav.getState();
  if (!graph) return;
  const s = start();
  const route = nearestRestroom(graph, s, s.level, s.indoor, gender, s.opts);
  finish(route, `Nearest ${gender === "F" ? "ladies" : "gents"} restroom (position estimated, may be on another floor).`, "No restroom found.");
}
