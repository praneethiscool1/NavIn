// NavIn data pipeline: raw sources (data/source) -> app-ready JSON (public/data).
// Plain Node, no dependencies. Run with `npm run data` (also runs before `npm run build`).
// Rule: the app never reads raw sources. If a source is wrong, the checks at the bottom fail the build.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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
  return { podId: pod.id, wing: pod.wing, color: wingsSrc.wingColors[pod.wing], ring, centroid: centroid(ring) };
});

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

// ---- 4. Checks: bad data fails the build, not the user -----------------------
const fail = (m) => { console.error("DATA CHECK FAILED: " + m); process.exit(1); };
const outline = buildings.find((b) => b.role === "prp-outline"), body = buildings.find((b) => b.role === "prp-body");
if (!outline || Math.abs(outline.areaM2 - 13232.7) > 5) fail("PRP outline area moved: " + outline?.areaM2);
if (!body || Math.abs(body.areaM2 - 11792.8) > 5) fail("PRP body area moved: " + body?.areaM2);
if (entrances.length !== 10) fail("expected 10 entrances, got " + entrances.length);
const c1 = entrances.find((e) => e.ref === "C1");
if (!c1 || Math.hypot(c1.x, c1.z) > 0.5) fail("C1 is not the origin");
if (rooms.length !== 531) fail("expected 531 rooms, got " + rooms.length);
if (rooms.filter((r) => r.kind === "restroom").length !== 80) fail("expected 80 restroom rows");
for (const e of entrances.filter((e) => e.pod)) { // each entrance must sit on its wing after the KML correction
  const w = wings.find((x) => x.podId === e.pod);
  const d = Math.min(...w.ring.map(([x, z]) => Math.hypot(x - e.x, z - e.z)));
  if (d > 40) fail("entrance " + e.ref + " is " + d.toFixed(0) + " m from wing " + e.pod);
}
const unmapped = rooms.filter((r) => r.level >= 0 && !r.wing).length;
console.log(`world.json: ${buildings.length} buildings, ${paths.length} paths, ${entrances.length} entrances, ${wings.length} wing pods`);
console.log(`rooms.json: ${rooms.length} rooms, ${rooms.filter((r) => r.kind === "restroom").length} restrooms, ${unmapped} without a wing (known KML gaps)`);
