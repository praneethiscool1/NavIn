// NavIn data pipeline: raw sources (data/source) -> app-ready JSON (public/data).
// Plain Node, no dependencies. Run with `npm run data` (also runs before `npm run build`).
// Rule: the app never reads raw sources. If a source is wrong, the checks at the bottom fail the build.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import polygonClipping from "polygon-clipping";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => join(root, "data/source", f);
const out = (f) => join(root, "public/data", f);
mkdirSync(join(root, "public/data"), { recursive: true });

// ---- 1. Coordinate system -------------------------------------------------
// World origin = C1 main entrance (OSM node/14045709803). +x = East, +z = South (so north is -z), +y = up.
const ORIGIN = { lat: 12.9710753, lon: 79.1663002 };
const phi = (ORIGIN.lat * Math.PI) / 180;
const M_PER_DEG_LAT = 111132.92 - 559.82 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi);
const M_PER_DEG_LON = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi);
const toLocal = (lon, lat) => [
  round((lon - ORIGIN.lon) * M_PER_DEG_LON),
  round(-(lat - ORIGIN.lat) * M_PER_DEG_LAT),
];
function round(n, d = 2) { const k = 10 ** d; return Math.round(n * k) / k; }
function ringArea(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) / 2;
}
const centroid = (ring) => {
  const n = ring.length;
  return [round(ring.reduce((s, p) => s + p[0], 0) / n), round(ring.reduce((s, p) => s + p[1], 0) / n)];
};

// ---- 2. OpenStreetMap -> world.json ----------------------------------------
// Wing colours: the KML styling is the map author's own choice; a public note (vit-map.vercel.app, unverified, second-hand)
// says the PRP road-side site sign uses A blue, B orange, C yellow, D indigo, E green. We use the sign colours (tag: estimated) until photographed.
const SIGN_COLORS = { A: "#2f7fd6", B: "#f08a24", C: "#f9a825", D: "#4b4fb8", E: "#5fae4a" };
const osm = JSON.parse(readFileSync(src("prp.geojson"), "utf8"));
const wingsSrc = JSON.parse(readFileSync(src("wings.json"), "utf8"));
const FLOOR_H = 4.0; // ESTIMATED. Replace after measuring stair risers on site.

const ROLE = {
  "way/1542862452": "prp-outline", // building=university, building:levels=8, 13,233 m2 (includes canopies)
  "way/1544022309": "prp-body",    // building:part=university, 11,793 m2 main structural body
  "way/1543934178": "annex",
  "way/1543934177": "annex",       // Pre-Clinical Research Laboratory
  "way/741165347": "mgb",
  "way/1558831284": "construction",
};
let graph;
const buildings = [], paths = [], entrances = [];
for (const f of osm.features) {
  const p = f.properties, g = f.geometry, id = f.id;
  if (g.type === "Polygon" && (p.building || p["building:part"])) {
    const ring = g.coordinates[0].slice(0, -1).map(([lon, lat]) => toLocal(lon, lat));
    const role = ROLE[id] ?? (p["building:part"] === "roof" ? "prp-roof" : "other");
    const levels = role === "prp-body" ? 8 : null;
    // Heights: only the PRP body is derived from tags (8 levels x floor height). Everything else is a rough context guess.
    // Roof canopies are thin plates raised above head height (people walk under them), not solid blocks. Both numbers estimated.
    const baseM = role === "prp-roof" ? 3.6 : 0;
    const heightM = role === "prp-body" ? 8 * FLOOR_H : role === "prp-roof" ? 0.4 : role === "prp-outline" ? 0.3 : role === "mgb" ? 14 : role === "annex" ? 9 : role === "construction" ? 12 : 3;
    buildings.push({ id, role, name: p.name ?? null, areaM2: round(ringArea(ring), 1), levels, baseM, heightM, heightTag: role === "prp-body" ? "estimated" : "estimated", ring });
  } else if (g.type === "LineString" && p.highway) {
    const kind = p.highway === "steps" ? "steps" : p.highway === "footway" ? "footway" : "road";
    paths.push({ id, kind, name: p.name ?? null, tunnel: p.tunnel === "yes" || p.layer === "-1", points: g.coordinates.map(([lon, lat]) => toLocal(lon, lat)) });
  } else if (g.type === "Point" && p.entrance) {
    const [lon, lat] = g.coordinates;
    const [x, z] = toLocal(lon, lat);
    entrances.push({ id, ref: p.ref ?? null, kind: p.entrance, lat, lon, x, z, addrFlats: p["addr:flats"] ?? null, pod: p.ref ? wingsSrc.entranceToPod[p.ref] ?? null : null });
  }
}
// KML wing polygons: shifted onto the OSM footprint (see wings.json) and converted to local metres.
const sh = wingsSrc.kmlToOsmShiftM;
const dLon = sh.east / M_PER_DEG_LON, dLat = sh.north / M_PER_DEG_LAT;
const wings = wingsSrc.pods.map((pod) => {
  const ring = pod.kmlPolygonLonLat.map(([lon, lat]) => toLocal(lon + dLon, lat + dLat));
  return { podId: pod.id, wing: pod.wing, color: SIGN_COLORS[pod.wing] ?? wingsSrc.wingColors[pod.wing], ring, centroid: centroid(ring) };
});

// The KML pods are traced from oblique imagery, so even after the shift they overhang the real footprint.
// Clip each pod to the OSM body so floors/roof caps never stick out of the building ("clip" = largest piece).
{
  const bodyRing = buildings.find((b) => b.role === "prp-body").ring;
  const close = (r) => [...r, r[0]];
  for (const w of wings) {
    const res = polygonClipping.intersection([close(w.ring)], [close(bodyRing)]);
    let best = null;
    for (const poly of res) { const r = poly[0].slice(0, -1); const a = Math.abs(ringArea(r)); if (!best || a > best.a) best = { a, r }; }
    w.clip = best && best.a > 40 ? best.r.map(([x, z]) => [round(x), round(z)]) : w.ring;
    w.clipCentroid = centroid(w.clip).map((v) => round(v));
    w.clipAreaM2 = round(best ? best.a : Math.abs(ringArea(w.ring)), 0);
  }
}

const world = {
  schemaVersion: 1,
  generatedFrom: { osm: "data/source/prp.geojson (Overpass export, " + osm.timestamp + ", ODbL)", wings: "data/source/wings.json (student KML, corrected)" },
  origin: { ...ORIGIN, name: "C1 main entrance", osmNode: "node/14045709803", tag: "verified" },
  mPerDeg: { lat: round(M_PER_DEG_LAT, 2), lon: round(M_PER_DEG_LON, 2), tag: "derived" },
  axisBearingDeg: { value: 172, note: "long walls of blocks A and E run at ~172 deg; true-north world, rotate only indoor local frames", tag: "derived" },
  floorHeightM: { value: FLOOR_H, tag: "estimated" },
  levels: [
    { index: -1, label: "B", name: "Lower Ground (partial: gallery, green rooms)", tag: "verified" },
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ index: i, label: i === 0 ? "G" : String(i), name: i === 0 ? "Ground" : "Floor " + i, tag: "verified" })),
  ],
  buildings, paths, entrances, wings,
};
writeFileSync(out("world.json"), JSON.stringify(world));

// ---- 3. VIT room table -> rooms.json ---------------------------------------
function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows; head[0] = head[0].replace(/^﻿/, "");
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const raw = parseCsv(readFileSync(src("PRP-room-inventory.csv"), "utf8"));
// Rooms named in public sources but missing from the inventory (see data/source/extra-rooms.json). Wing comes from the number ranges.
{
  const have = new Set(raw.map((r) => r.room_label.trim()));
  for (const x of JSON.parse(readFileSync(src("extra-rooms.json"), "utf8"))) if (!have.has(x.room_label)) raw.push({ block_label: "", length_printed: "", breadth_printed: "", area_m2: "", ...x });
}

// Wing lookup from KML room ranges. Level comes from the number itself (G = 0, 1xx = floor 1 ...).
const rangeIndex = [];
for (const pod of wingsSrc.pods) {
  for (const tok of pod.kmlRooms.split(/\s+/)) {
    const m = tok.match(/^(G?)(\d+)(?:-(\d+))?$/);
    if (!m) continue; // skips "G-NA", "7-NA"
    const a = +m[2], b = m[3] ? +m[3] : a;
    rangeIndex.push({ pod: pod.id, wing: pod.wing, g: m[1] === "G", a, b });
  }
}
function parent(label) { const m = label.trim().match(/^(G?)(\d+)/); return m ? { g: m[1] === "G", n: +m[2] } : null; }
function kindOf(use) {
  const u = (use || "").toLowerCase();
  if (/toilet/.test(u)) return "restroom";
  if (/class ?room/.test(u)) return "classroom";
  if (/\blab|laborator/.test(u)) return "lab";
  if (/cabin/.test(u)) return "cabin";
  if (/cafeteria/.test(u)) return "cafeteria";
  if (/electrical/.test(u)) return "electrical";
  if (/hall|auditorium|gallery/.test(u)) return "hall";
  return "other";
}
const restroomMeta = (use) => /ladies|female/i.test(use) ? { gender: "F", staff: /staff/i.test(use) } : /gents|male/i.test(use) ? { gender: "M", staff: /staff/i.test(use) } : { gender: null, staff: false };

const rooms = raw.map((r) => {
  const level = +r.level, label = r.room_label.trim();
  const flags = (r.flags || "").split("|").filter(Boolean);
  const par = parent(label);
  // Several pods can list the same number (e.g. KML lists 216-217 under both the Main Entrance pod and pod F).
  // Rule: the narrowest range is the most specific claim, so it wins; a tie between different wings stays unassigned.
  const all = par && level >= 0 ? rangeIndex.filter((x) => x.g === par.g && par.n >= x.a && par.n <= x.b) : [];
  const narrow = all.length ? Math.min(...all.map((x) => x.b - x.a)) : 0;
  const hits = all.filter((x) => x.b - x.a === narrow);
  const wings = [...new Set(hits.map((h) => h.wing))];
  const pods = [...new Set(hits.map((h) => h.pod))];
  let blockLabel = r.block_label || null;
  if (/^PRP Block-(\d+)$/.test(blockLabel ?? "") && flags.includes("block_label_sequence_needs_check")) { blockLabel = "PRP Block-1"; flags.push("block_label_repaired_from_autofill"); }
  if (!blockLabel) flags.push("blank_block_label");
  const L = r.length_printed ? +r.length_printed : null, B = r.breadth_printed ? +r.breadth_printed : null;
  const areaM2 = r.area_m2 ? +r.area_m2 : null;
  const dimsFit = L && B && areaM2 ? Math.abs(L * B - areaM2) / areaM2 : null;
  const use = r.use || null, kind = kindOf(use);
  return {
    id: label.replace(/\s+/g, "_"), label, level, levelLabel: level === -1 ? "B" : level === 0 ? "G" : String(level),
    vitBlock: blockLabel, wing: wings.length === 1 ? wings[0] : null, podCandidates: pods, wingTag: wings.length ? "estimated" : "missing",
    school: r.school || null, use, kind, ...(kind === "restroom" ? restroomMeta(use ?? "") : {}),
    areaM2, dimsM: L && B ? { length: L, breadth: B, tag: dimsFit !== null && dimsFit <= 0.02 ? "derived" : "estimated" } : null,
    flags,
  };
});
writeFileSync(out("rooms.json"), JSON.stringify(rooms));

// ---- 3b. Walking graph -> graph.json ------------------------------------------
// Outdoor part: real OSM roads/footways. OSM has no connectors from entrances to paths (9-36 m gaps), so each
// entrance is joined to its nearest path point by an INFERRED edge (flagged, to be verified on site).
// Indoor part: the student's E2 step-count survey, anchored at the OSM E2 node. Orientation is PROVISIONAL:
// the footprint only fixes the corridor axis (E-W entry), not whether G31 lies north or south of the junction.
const PILOT = { anchor: "E2", inwardBearingDeg: 82, xAxisPointsSouth: true, status: "provisional" };
{
  const segDist = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1]; let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1); t = Math.max(0, Math.min(1, t)); const q = [a[0] + t * dx, a[1] + t * dz]; return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q, t }; };
  const polylines = paths.filter((p) => !p.tunnel).map((p) => ({ id: p.id, kind: p.kind, pts: p.points.map((q) => [...q]) }));
  const nodes = new Map(), edges = [];
  const nodeAt = (x, z, kind = "path", extra = {}) => { const k = Math.round(x * 2) + "," + Math.round(z * 2); if (!nodes.has(k)) nodes.set(k, { id: "o:" + nodes.size, x: round(x), z: round(z), level: 0, indoor: false, kind, ...extra }); return nodes.get(k); };
  const connectors = [];
  for (const e of entrances.filter((e) => e.ref)) { // split the nearest segment at the closest point, then add a connector
    let best = null;
    polylines.forEach((pl, pi) => { for (let i = 0; i < pl.pts.length - 1; i++) { const r = segDist([e.x, e.z], pl.pts[i], pl.pts[i + 1]); if (!best || r.d < best.d) best = { ...r, pi, i }; } });
    polylines[best.pi].pts.splice(best.i + 1, 0, best.q.map((v) => round(v)));
    connectors.push({ ref: e.ref, e, q: best.q, d: best.d });
  }
  for (const pl of polylines) for (let i = 0; i < pl.pts.length - 1; i++) {
    const a = nodeAt(...pl.pts[i]), b = nodeAt(...pl.pts[i + 1]);
    if (a.id !== b.id) edges.push({ a: a.id, b: b.id, len: round(Math.hypot(a.x - b.x, a.z - b.z)), kind: pl.kind, accessible: true });
  }
  for (const c of connectors) {
    const en = nodeAt(c.e.x, c.e.z, "entrance", { ref: c.ref, osm: c.e.id }); en.id = "ent:" + c.ref;
    const pn = nodeAt(c.q[0], c.q[1]);
    edges.push({ a: en.id, b: pn.id, len: round(c.d), kind: "connector", inferred: true, accessible: true });
  }
  // indoor pilot (wing E, ground floor), from the student survey
  const survey = JSON.parse(readFileSync(src("e2-student-survey.json"), "utf8"));
  const th = (PILOT.inwardBearingDeg * Math.PI) / 180, fx = Math.sin(th), fz = -Math.cos(th);
  const sg = PILOT.xAxisPointsSouth ? 1 : -1, rx = -fz * sg, rz = fx * sg;
  const e2 = entrances.find((e) => e.ref === PILOT.anchor);
  const idOf = { "e2-out": "ent:E2" };
  for (const n of survey.nodes) {
    if (n.id === "e2-out") continue; // the OSM E2 entrance node plays this role
    const id = n.id === "e2" ? "pilot:e2-in" : n.kind === "destination" ? "room:" + n.id.toUpperCase() : "pilot:" + n.id;
    idOf[n.id] = id;
    // pilot nodes bypass nodeAt (which merges nodes within 0.5 m) so "inside E2" stays distinct from the OSM E2 node
    nodes.set(id, { id, x: round(e2.x + n.x * rx + n.y * fx), z: round(e2.z + n.x * rz + n.y * fz), level: 0, indoor: true, kind: n.kind === "destination" ? "room" : "junction", pilot: true });
  }
  const nodeById = (id) => [...nodes.values()].find((n) => n.id === id);
  // the survey puts e2-out 3 m before e2; the OSM E2 node sits on the wall, so the stairs edge is the survey's 3.1 m
  for (const ed of survey.edges) {
    const a = nodeById(idOf[ed.from]), b = nodeById(idOf[ed.to]);
    edges.push({ a: a.id, b: b.id, len: ed.lengthM ?? round(Math.hypot(a.x - b.x, a.z - b.z)), kind: ed.kind === "stairs" ? "stairs" : "corridor", accessible: ed.kind !== "stairs", status: "unverified" });
  }

  const byId = new Map([...nodes.values()].map((n) => [n.id, n]));
  // ---- multi-floor estimate: every pod gets a corridor loop, a core (stairs + lift) and rooms on each level ----
  // ALL of this is ESTIMATED: rooms are spaced evenly round the inset of each wing's footprint in room-number order.
  // It makes search/routing/floor views work now; real corridor shapes replace it when the on-campus captures arrive.
  const podOf = (r) => r.podCandidates?.[0] ?? (r.wing ? wings.find((w) => w.wing === r.wing)?.podId : null) ?? "C-MAIN";
  const podById = new Map(wings.map((w) => [w.podId, w]));
  const natural = (a, b) => a.label.localeCompare(b.label, undefined, { numeric: true });
  const pilotRoom = (r) => byId.has("room:" + r.label.toUpperCase()) && byId.get("room:" + r.label.toUpperCase()).pilot;
  const LEVELS = [-1, 0, 1, 2, 3, 4, 5, 6, 7];
  const scaleRing = (ring, c, k) => ring.map(([x, z]) => [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k]);
  const meanR = (ring, c) => ring.reduce((a, [x, z]) => a + Math.hypot(x - c[0], z - c[1]), 0) / ring.length;
  const perim = (ring) => { const seg = []; let tot = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([a, b, l]); tot += l; } return { seg, tot }; };
  const along = (pr, t) => { let d = ((t % 1) + 1) % 1 * pr.tot; for (const [a, b, l] of pr.seg) { if (d <= l) { const u = l ? d / l : 0; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; } d -= l; } return pr.seg[0][0]; };
  const addNode = (id, x, z, level, kind, extra = {}) => { const n = { id, x: round(x), z: round(z), level, indoor: true, kind, est: true, ...extra }; nodes.set(id, n); byId.set(id, n); return n; };
  const addEdge = (a, b, kind, extra = {}) => { const A = byId.get(a), B = byId.get(b); edges.push({ a, b, len: round(Math.hypot(A.x - B.x, A.z - B.z)), kind, accessible: true, status: "estimated", ...extra }); };
  const pilotRooms = [];
  const loops = new Map(); // `${pod}|${level}` -> [door node ids in loop order]
  const seenIds = new Set();
  for (const w of wings) {
    const c = w.clipCentroid, R = meanR(w.clip, c);
    const roomRing = scaleRing(w.clip, c, Math.max(0.5, 1 - 4.5 / R)), loopRing = scaleRing(w.clip, c, Math.max(0.3, 1 - 9 / R));
    const rp = perim(roomRing), lp = perim(loopRing);
    for (const L of LEVELS) {
      if (L === -1 && w.podId !== "C-MAIN") continue;
      const core = addNode(`core:${w.podId}:${L}`, c[0], c[1], L, "junction", { pod: w.podId });
      const list = rooms.filter((r) => r.level === L && podOf(r) === w.podId).sort(natural);
      const doors = [];
      const n = list.length;
      list.forEach((r, i) => {
        const t = (i + 0.5) / n;
        const [rx, rz] = along(rp, t), [dx, dz] = along(lp, t);
        const pil = pilotRoom(r);
        let id = "room:" + r.id; while (seenIds.has(id)) id += "+"; seenIds.add(id);
        r.node = pil ? "room:" + r.label.toUpperCase() : id;
        r.podId = w.podId;
        if (pil) { const pn = byId.get(r.node); r.x = pn.x; r.z = pn.z; r.posTag = "unverified"; pilotRooms.push(r); return; }
        r.x = round(rx); r.z = round(rz); r.posTag = "estimated"; r.doorX = round(dx); r.doorZ = round(dz);
        const door = addNode(`door:${id.slice(5)}`, dx, dz, L, "junction", { pod: w.podId });
        addNode(id, rx, rz, L, r.kind === "restroom" ? "restroom" : "room", { pod: w.podId, ...(r.kind === "restroom" ? { gender: r.gender ?? null, staff: !!r.staff } : {}) });
        addEdge(id, door.id, "corridor");
        doors.push(door.id);
      });
      for (let i = 0; i < doors.length; i++) if (doors.length > 1 && (i + 1 < doors.length || doors.length > 2)) addEdge(doors[i], doors[(i + 1) % doors.length], "corridor");
      const spokes = Math.min(doors.length, 3); for (let k = 0; k < spokes; k++) addEdge(core.id, doors[Math.floor((k * doors.length) / spokes)], "corridor");
      if (!doors.length) { const lp0 = along(lp, 0); const h = addNode(`door:${w.podId}:${L}:hub`, lp0[0], lp0[1], L, "junction", { pod: w.podId }); addEdge(core.id, h.id, "corridor"); doors.push(h.id); }
      loops.set(w.podId + "|" + L, doors);
    }
    for (const L of LEVELS) { // stairs and lift between consecutive levels (same core position: estimated)
      if (!byId.has(`core:${w.podId}:${L}`) || !byId.has(`core:${w.podId}:${L + 1}`)) continue;
      edges.push({ a: `core:${w.podId}:${L}`, b: `core:${w.podId}:${L + 1}`, len: 6, kind: "stairs", accessible: false, status: "estimated" });
      edges.push({ a: `core:${w.podId}:${L}`, b: `core:${w.podId}:${L + 1}`, len: 4, kind: "lift", accessible: true, status: "estimated" });
    }
  }
  for (const r of pilotRooms) { // pilot rooms: door faces the nearest corridor-loop node of wing E, ground floor
    let best = null; for (const d of loops.get("E|0") ?? []) { const dd = Math.hypot(byId.get(d).x - r.x, byId.get(d).z - r.z); if (!best || dd < best.dd) best = { d, dd }; }
    if (best) { r.doorX = byId.get(best.d).x; r.doorZ = byId.get(best.d).z; }
  }
  // neighbouring pods link where their loops come within 40 m (one link per pair per level)
  const pods = wings.map((w) => w.podId);
  for (const L of LEVELS) for (let i = 0; i < pods.length; i++) for (let j = i + 1; j < pods.length; j++) {
    const A = loops.get(pods[i] + "|" + L), B = loops.get(pods[j] + "|" + L); if (!A || !B) continue;
    let best = null; for (const a of A) for (const b of B) { const d = Math.hypot(byId.get(a).x - byId.get(b).x, byId.get(a).z - byId.get(b).z); if (!best || d < best.d) best = { a, b, d }; }
    if (best && best.d < 40) addEdge(best.a, best.b, "corridor");
  }
  // every level must be one connected piece on its own (otherwise step-free routes would be forced round via other floors):
  // keep joining the two closest separate groups of pods until only one is left
  for (const L of LEVELS) {
    const here = pods.filter((p) => loops.has(p + "|" + L)); const parent = new Map(here.map((p) => [p, p]));
    const find = (p) => (parent.get(p) === p ? p : find(parent.get(p)));
    const podEdges = edges.filter((e) => e.kind === "corridor" && byId.get(e.a)?.level === L && byId.get(e.b)?.level === L && byId.get(e.a).pod && byId.get(e.b).pod && byId.get(e.a).pod !== byId.get(e.b).pod);
    for (const e of podEdges) parent.set(find(byId.get(e.a).pod), find(byId.get(e.b).pod));
    for (;;) {
      let best = null;
      for (const pa of here) for (const pb of here) { if (find(pa) === find(pb)) continue; for (const a of loops.get(pa + "|" + L)) for (const b of loops.get(pb + "|" + L)) { const d = Math.hypot(byId.get(a).x - byId.get(b).x, byId.get(a).z - byId.get(b).z); if (!best || d < best.d) best = { a, b, d, pa, pb }; } }
      if (!best) break;
      addEdge(best.a, best.b, "corridor"); parent.set(find(best.pa), find(best.pb));
    }
  }
  // ground floor: each named entrance walks into its pod; pilot junction joins the E loop
  for (const e of entrances.filter((e) => e.ref && e.pod)) {
    const L0 = loops.get(e.pod + "|0"); if (!L0) continue;
    let best = null; for (const d of L0) { const dd = Math.hypot(byId.get(d).x - e.x, byId.get(d).z - e.z); if (!best || dd < best.dd) best = { d, dd }; }
    if (best && byId.has("ent:" + e.ref) && !(e.ref === "E2")) addEdge("ent:" + e.ref, best.d, "corridor");
  }
  if (byId.has("pilot:j1")) { const L0 = loops.get("E|0"); const j = byId.get("pilot:j1"); let best = null; for (const d of L0) { const dd = Math.hypot(byId.get(d).x - j.x, byId.get(d).z - j.z); if (!best || dd < best.dd) best = { d, dd }; } addEdge("pilot:j1", best.d, "corridor", { status: "unverified" }); }
  graph = { schemaVersion: 2, nodes: [...nodes.values()], edges, pilot: { ...PILOT, note: "indoor layout from an unverified step-count survey; orientation provisional" } };
  writeFileSync(out("graph.json"), JSON.stringify(graph));
  writeFileSync(out("rooms.json"), JSON.stringify(rooms)); // rewritten with estimated x/z + graph node per room
}

// ---- 4. Checks: bad data fails the build, not the user -----------------------
const fail = (m) => { console.error("DATA CHECK FAILED: " + m); process.exit(1); };
const outline = buildings.find((b) => b.role === "prp-outline"), body = buildings.find((b) => b.role === "prp-body");
if (!outline || Math.abs(outline.areaM2 - 13232.7) > 5) fail("PRP outline area moved: " + outline?.areaM2);
if (!body || Math.abs(body.areaM2 - 11792.8) > 5) fail("PRP body area moved: " + body?.areaM2);
if (entrances.length !== 10) fail("expected 10 entrances, got " + entrances.length);
const c1 = entrances.find((e) => e.ref === "C1");
if (!c1 || Math.hypot(c1.x, c1.z) > 0.5) fail("C1 is not the origin");
if (rooms.length !== 531 + 5) fail("expected 536 rooms (531 inventory + 5 extra), got " + rooms.length);
if (rooms.filter((r) => r.kind === "restroom").length !== 80) fail("expected 80 restroom rows");
for (const e of entrances.filter((e) => e.pod)) { // each entrance must sit on its wing after the KML correction
  const w = wings.find((x) => x.podId === e.pod);
  const d = Math.min(...w.ring.map(([x, z]) => Math.hypot(x - e.x, z - e.z)));
  if (d > 40) fail("entrance " + e.ref + " is " + d.toFixed(0) + " m from wing " + e.pod);
}
{ // graph checks: every named entrance reachable from C1; connectors stay modest
  const adj = new Map(); for (const e of graph.edges) { (adj.get(e.a) ?? adj.set(e.a, []).get(e.a)).push(e.b); (adj.get(e.b) ?? adj.set(e.b, []).get(e.b)).push(e.a); }
  const seen = new Set(["ent:C1"]), q = ["ent:C1"]; while (q.length) for (const n of adj.get(q.pop()) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  for (const ref of ["C1", "C2", "C3", "A1", "E1", "E2"]) if (!seen.has("ent:" + ref)) fail("entrance " + ref + " is not connected to C1 in graph.json");
  if (!seen.has("room:G31")) fail("room G31 is not reachable");
  const lost = rooms.filter((r) => !r.node || !seen.has(r.node)); if (lost.length) fail(lost.length + " rooms unreachable from C1, e.g. " + lost.slice(0, 5).map((r) => r.label).join(", "));
  const ids = new Set(graph.nodes.map((n) => n.id)); if (ids.size !== graph.nodes.length) fail("duplicate graph node ids");
  for (const w of wings) if (w.clipAreaM2 < 150) fail("wing " + w.podId + " clipped to only " + w.clipAreaM2 + " m2");
  const longConn = graph.edges.filter((e) => e.kind === "connector" && e.len > 45); if (longConn.length) fail("connector longer than 45 m");
  console.log(`graph.json: ${graph.nodes.length} nodes, ${graph.edges.length} edges (${graph.edges.filter((e) => e.inferred).length} inferred connectors, ${graph.edges.filter((e) => e.status === "unverified").length} unverified indoor)`);
}
console.log("wing clip areas m2: " + wings.map((w) => w.podId + "=" + w.clipAreaM2).join(" "));
const unmapped = rooms.filter((r) => r.level >= 0 && !r.wing).length;
console.log(`world.json: ${buildings.length} buildings, ${paths.length} paths, ${entrances.length} entrances, ${wings.length} wing pods`);
console.log(`rooms.json: ${rooms.length} rooms, ${rooms.filter((r) => r.kind === "restroom").length} restrooms, ${unmapped} without a wing (known KML gaps)`);
