import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Graph, describeRoute, type GraphData } from "./graph";
import { nearestRestroom } from "./restroom";
import type { Room } from "./types";

const data = JSON.parse(readFileSync("public/data/graph.json", "utf8")) as GraphData;
const rooms = JSON.parse(readFileSync("public/data/rooms.json", "utf8")) as Room[];
const g = new Graph(data);
const lab = (l: number) => (l === 0 ? "G" : l === -1 ? "B" : String(l));
const c1 = g.nodes.get("ent:C1")!;

describe("multi-floor graph (real data)", () => {
  it("every room has a node and is reachable from C1", () => {
    for (const r of rooms) {
      expect(r.node, r.label).toBeTruthy();
      expect(g.routeBetween("ent:C1", r.node!), r.label).not.toBeNull();
    }
  });
  it("a floor-5 room needs a lift/stairs step and says so", () => {
    const r5 = rooms.find((r) => r.level === 5)!;
    const route = g.routeFrom(c1.x, c1.z, 0, (n) => n.id === r5.node, { startIndoor: false })!;
    expect(route.points.some((p) => p.level === 5)).toBe(true);
    const steps = describeRoute(g, route, lab);
    expect(steps.some((s) => s.startsWith("Take the") && s.includes("floor 5"))).toBe(true);
    expect(steps[0]).toMatch(/^Walk to entrance/);
    expect(steps.at(-1)).toMatch(/^Arrive at (room|restroom) /);
  });
  it("step-free routing never uses stairs", () => {
    const r5 = rooms.find((r) => r.level === 5)!;
    const route = g.routeFrom(c1.x, c1.z, 0, (n) => n.id === r5.node, { startIndoor: false, accessibleOnly: true })!;
    expect(route.legs.some((l) => l.kind === "stairs")).toBe(false);
    expect(route.legs.some((l) => l.kind === "lift")).toBe(true);
    expect(route.usesEstimated).toBe(true);
  });
  it("nearest restroom is found for both genders from the entrance", () => {
    for (const gender of ["F", "M"] as const) {
      const r = nearestRestroom(g, c1, 0, false, gender);
      expect(r?.target.kind).toBe("restroom");
      expect(r?.target.gender).toBe(gender);
    }
  });
});
