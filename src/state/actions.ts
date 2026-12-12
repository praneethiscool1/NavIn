import { nearestRestroomWing } from "@/engine/restroom";
import type { Room } from "@/engine/types";
import { player, useNav } from "./store";

const here = () => ({ x: player.x, z: player.z });

/** Route from where the character is to a room. Indoor legs exist only for the pilot rooms; otherwise we go to the wing's entrance. */
export function routeToRoom(r: Room) {
  const { graph, world, setRoute } = useNav.getState();
  if (!graph || !world) return;
  const p = here();
  const exact = graph.routeFrom(p.x, p.z, 0, (n) => n.id === `room:${r.label}`);
  if (exact) { setRoute(exact, "Includes provisional indoor corridor positions (unverified until the on-campus captures)."); return; }
  const pods = new Set(world.wings.filter((w) => r.podCandidates.includes(w.podId) || w.wing === r.wing).map((w) => w.podId));
  const refs = new Set(world.entrances.filter((e) => e.ref && e.pod && pods.has(e.pod)).map((e) => e.ref!));
  const toWing = refs.size ? graph.routeFrom(p.x, p.z, 0, (n) => n.kind === "entrance" && !!n.ref && refs.has(n.ref)) : null;
  if (toWing) { setRoute(toWing, `Leads to entrance ${toWing.target.ref}. Inside the building is not mapped yet, so the last part is up to you.`); return; }
  setRoute(null, "No walkable route found to this room's wing yet.");
}

export function routeToNearestRestroom(gender: "F" | "M") {
  const { graph, world, rooms, setRoute } = useNav.getState();
  if (!graph || !world) return;
  const pick = nearestRestroomWing(graph, world, rooms, here(), 0, gender);
  if (!pick) { setRoute(null, "No ground-floor restroom data found for that."); return; }
  setRoute(pick.route, `Nearest ${gender === "F" ? "ladies" : "gents"} restroom on the ground floor is in wing ${pick.wing} (entrance ${pick.entranceRef}). Exact position inside the wing is not mapped yet.`);
}
