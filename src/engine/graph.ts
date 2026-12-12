// Walking graph + shortest paths. Pure TypeScript: no React, no Three.js, so it can be tested on its own.
// Nodes are places (entrances, junctions, doors); edges are walkable links with a length in metres.
// Floors: every node has a `level`. Stairs and lifts are just edges between nodes on different levels.

export type NodeKind = "path" | "entrance" | "junction" | "room" | "stairs" | "lift" | "restroom";
export type EdgeKind = "road" | "footway" | "corridor" | "stairs" | "lift" | "connector";

export interface GNode { id: string; x: number; z: number; level: number; indoor: boolean; kind: NodeKind; ref?: string; pilot?: boolean; est?: boolean; pod?: string; gender?: "F" | "M" | null; staff?: boolean }
export interface GEdge { a: string; b: string; len: number; kind: EdgeKind; accessible?: boolean; inferred?: boolean; status?: string }
export interface GraphData { nodes: GNode[]; edges: GEdge[] }

export interface RoutePoint { x: number; z: number; level: number; nodeId?: string }
export interface Route {
  points: RoutePoint[];      // polyline to draw, starts at the user's snapped position
  nodeIds: string[];         // graph nodes passed through
  lengthM: number;           // metres walked
  cost: number;              // length + penalties (what the algorithm minimised)
  usesInferred: boolean;     // true if any leg is a guessed connector
  usesUnverified: boolean;   // true if any leg comes from unverified survey data
  usesEstimated: boolean;    // true if any leg is a generated (not yet measured) indoor layout
  legs: { a: string; b: string; kind: EdgeKind }[]; // the edge actually used between consecutive nodes
  target: GNode;
}
export interface RouteOptions {
  accessibleOnly?: boolean;  // skip stairs / non-accessible edges
  stairsPenaltyM?: number;   // extra "cost" per stairs edge (default 6): people prefer lifts only mildly
  liftPenaltyM?: number;     // waiting time expressed as metres (default 12)
  startIndoor?: boolean | null; // snap the start to indoor corridors (true), outdoor paths (false), or either (null/undefined)
}

const DEFAULTS = { stairsPenaltyM: 6, liftPenaltyM: 12 };

/** Tiny binary min-heap so Dijkstra stays fast on a few thousand nodes. */
class Heap {
  private a: [number, string][] = [];
  get size() { return this.a.length; }
  push(d: number, id: string) { const a = this.a; a.push([d, id]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop(): [number, string] {
    const a = this.a, top = a[0], last = a.pop()!;
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
}

export interface Snap { x: number; z: number; level: number; dist: number; edge: GEdge; t: number }

export class Graph {
  readonly nodes = new Map<string, GNode>();
  readonly edges: GEdge[];
  private adj = new Map<string, { to: string; edge: GEdge }[]>();

  constructor(data: GraphData) {
    this.edges = data.edges;
    for (const n of data.nodes) { this.nodes.set(n.id, n); this.adj.set(n.id, []); }
    for (const e of data.edges) {
      if (!this.nodes.has(e.a) || !this.nodes.has(e.b)) throw new Error(`edge references unknown node: ${e.a} - ${e.b}`);
      this.adj.get(e.a)!.push({ to: e.b, edge: e }); this.adj.get(e.b)!.push({ to: e.a, edge: e });
    }
  }

  private edgeCost(e: GEdge, o: RouteOptions): number | null {
    if (o.accessibleOnly && (e.kind === "stairs" || e.accessible === false)) return null;
    const pen = e.kind === "stairs" ? o.stairsPenaltyM ?? DEFAULTS.stairsPenaltyM : e.kind === "lift" ? o.liftPenaltyM ?? DEFAULTS.liftPenaltyM : 0;
    return e.len + pen;
  }

  /** Nearest point on any edge of `level` (or any level if null). Used to put a GPS fix "on the map". */
  snap(x: number, z: number, level: number | null, maxDist = Infinity, indoor: boolean | null = null): Snap | null {
    let best: Snap | null = null;
    for (const e of this.edges) {
      const a = this.nodes.get(e.a)!, b = this.nodes.get(e.b)!;
      if (a.level !== b.level) continue;               // stairs/lifts are not walkable "in between"
      if (level !== null && a.level !== level) continue;
      if (indoor !== null && (a.indoor !== indoor || b.indoor !== indoor)) continue; // entrance doors are neither: never start on them
      const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
      const t = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
      const px = a.x + t * dx, pz = a.z + t * dz, d = Math.hypot(x - px, z - pz);
      if (d <= maxDist && (!best || d < best.dist)) best = { x: px, z: pz, level: a.level, dist: d, edge: e, t };
    }
    return best;
  }

  /**
   * Shortest route from a free point (snapped to the graph) to the CLOSEST node satisfying `isTarget`.
   * Works for "go to room X" (target = that node) and for "nearest restroom" (target = any restroom node).
   */
  routeFrom(x: number, z: number, level: number, isTarget: (n: GNode) => boolean, opts: RouteOptions = {}, maxSnap = 120): Route | null {
    const s = this.snap(x, z, level, maxSnap, opts.startIndoor ?? null);
    if (!s) return null;
    const a = this.nodes.get(s.edge.a)!, b = this.nodes.get(s.edge.b)!;
    const toA = s.t * s.edge.len, toB = (1 - s.t) * s.edge.len;
    const dist = new Map<string, number>(), prev = new Map<string, string | null>(), heap = new Heap();
    const seed = (n: GNode, d: number) => { if (d < (dist.get(n.id) ?? Infinity)) { dist.set(n.id, d); prev.set(n.id, null); heap.push(d, n.id); } };
    seed(a, toA); seed(b, toB);
    let found: string | null = null;
    while (heap.size) {
      const [d, id] = heap.pop();
      if (d > (dist.get(id) ?? Infinity)) continue;
      if (isTarget(this.nodes.get(id)!)) { found = id; break; }
      for (const { to, edge } of this.adj.get(id)!) {
        const c = this.edgeCost(edge, opts); if (c === null) continue;
        const nd = d + c;
        if (nd < (dist.get(to) ?? Infinity)) { dist.set(to, nd); prev.set(to, id); heap.push(nd, to); }
      }
    }
    if (!found) return null;
    const ids: string[] = []; for (let c: string | null = found; c; c = prev.get(c) ?? null) ids.push(c);
    ids.reverse();
    const points: RoutePoint[] = [{ x: s.x, z: s.z, level: s.level }];
    const legs: Route["legs"] = [];
    let length = ids[0] === a.id ? toA : toB, usesInferred = false, usesUnverified = false, usesEstimated = false;
    for (const id of ids) { const n = this.nodes.get(id)!; points.push({ x: n.x, z: n.z, level: n.level, nodeId: id }); }
    for (let i = 0; i + 1 < ids.length; i++) {
      // parallel edges (stairs vs lift) exist: pick the one the search actually preferred, honouring the options
      const e = this.adj.get(ids[i])!.filter((q) => q.to === ids[i + 1]).map((q) => ({ e: q.edge, c: this.edgeCost(q.edge, opts) })).filter((q) => q.c !== null).sort((p, q) => p.c! - q.c!)[0].e;
      legs.push({ a: ids[i], b: ids[i + 1], kind: e.kind });
      length += e.len; usesInferred ||= !!e.inferred; usesUnverified ||= e.status === "unverified"; usesEstimated ||= e.status === "estimated";
    }
    const startEdge = s.edge; usesInferred ||= !!startEdge.inferred; usesUnverified ||= startEdge.status === "unverified"; usesEstimated ||= startEdge.status === "estimated";
    return { points, nodeIds: ids, lengthM: length, cost: dist.get(found)!, usesInferred, usesUnverified, usesEstimated, legs, target: this.nodes.get(found)! };
  }

  /** Route between two known nodes (convenience for tests and fixed destinations). */
  routeBetween(fromId: string, toId: string, opts: RouteOptions = {}): Route | null {
    const n = this.nodes.get(fromId); if (!n) return null;
    return this.routeFrom(n.x, n.z, n.level, (t) => t.id === toId, opts);
  }
}

/** Plain-English steps for a route: entrance, level changes (lift / stairs), arrival. */
export function describeRoute(g: Graph, r: Route, levelLabel: (l: number) => string): string[] {
  const steps: string[] = [];
  const nodes = r.nodeIds.map((id) => g.nodes.get(id)!);
  const firstEntrance = nodes.find((n) => n.kind === "entrance" && n.ref);
  if (firstEntrance && !nodes[0].indoor && nodes.some((n) => n.indoor)) steps.push(`Walk to entrance ${firstEntrance.ref}, go in`);
  for (const leg of r.legs) {
    if (leg.kind !== "lift" && leg.kind !== "stairs") continue;
    const a = g.nodes.get(leg.a)!, b = g.nodes.get(leg.b)!;
    steps.push(`Take the ${leg.kind} ${b.level > a.level ? "up" : "down"} to floor ${levelLabel(b.level)}`);
  }
  const t = nodes[nodes.length - 1];
  if (t) steps.push(t.kind === "entrance" ? `Arrive at entrance ${t.ref}` : `Arrive at ${t.kind === "restroom" ? "restroom " : "room "}${t.id.replace(/^room:/, "").replace(/\++$/, "")}`);
  return steps;
}
