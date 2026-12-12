# NavIn blueprint v2 (2026-12-12)
Pearl Research Park (PRP), VIT Vellore. Supersedes v1. Built from 3 research reports, the ChatGPT data pack, and (new) an OpenStreetMap export + the student Google My Maps KML, all cross-checked by recomputation (not by trusting any report).

## 1. What changed since v1
| Topic | v1 said | Now |
|---|---|---|
| Footprint | `missing` | **verified** from OSM: outline way/1542862452 = 13,232.7 m2 (67 vertices, `building:levels=8`), main body way/1544022309 = 11,792.8 m2, 3 roof canopies = 1,439.9 m2, bbox 154.9 x 202.7 m. All recomputed from `prp.geojson`. |
| Area hypothesis | "4.12 lakh ft2 may be Phase I" | **Retracted.** Body 11,793 m2 x 8 levels = 94,343 m2 (3.6% under VIT's 97,827 m2). 10.53 lakh ft2 describes the whole building. The 4.12 lakh figure is an older/partial number. The room table is simply incomplete (net 25,597 m2, no rows for wings A and B). |
| Gemini footprint maths | "drop it" | Half right. Dividing by 9 floors was wrong; by 8 (12,228 m2) is within 4% of OSM. "5 equal hexagons" is still wrong: there are **6 unequal wings (A-F)** plus an annex. |
| Wings | `estimated`, A-E | **6 wings A-F + Annex.** Wing room ranges (KML) predict 11 of 12 independent room labels (554/555 A, 440A A, 545A A, 539 E, 369 B, 665 B, 243 A, 348 A, 752 A, 404 C, 206 C). Only 407 conflicts (KML: C, BioMET: A). Tag stays `estimated`, confidence high. |
| Block-1/Block-2 vs A-F | unmapped | Block-1 = wings C and F (364 + 57 rows). Block-2 low series = E (45), high series = D (53). A and B have **0 rows** in VIT's table (explains the "missing" rooms). Recomputed from the CSV, `scripts/build-data.mjs`. |
| Origin and north | temp My Maps marker | Origin = **C1 main entrance** (OSM node/14045709803, 12.9710753, 79.1663002). Long walls run ~172 deg (about 8 deg off north). |
| E2 student survey | seed | Origin sits 19.8 m SE of the OSM E2 node (12.2 m E, 15.5 m S), inside the footprint. Use OSM E2, keep the survey as shape/spacing only. |
| KML geometry | usable | KML polygons are traced from oblique satellite imagery: best-fit shift is +7.2 m E, +21.6 m N (22.8 m; Gemini measured 23.8 m) vs OSM. After shifting, all 6 lettered OSM entrances fall on the right wing (0-0.9 m). Use for wing tinting only. |

## 2. Master spec (provenance-tagged)
Tags: verified | derived | estimated | missing.
```jsonc
{
  "origin":        { "C1": [12.9710753, 79.1663002], "tag": "verified", "src": "OSM node/14045709803" },
  "axisBearing":   { "deg": 172, "tag": "derived", "src": "long edges of OSM outline: 172.3, 172.9, 171.5" },
  "footprint":     { "outlineM2": 13232.7, "bodyM2": 11792.8, "canopiesM2": 1439.9, "tag": "verified", "src": "OSM export 2026-12-12" },
  "levelsAbove":   { "v": 8, "tag": "verified", "src": "VIT page G+7 and OSM building:levels=8" },
  "levelB":        { "tag": "verified (exists), missing (extent)", "src": "VIT tab 'Lower Ground Floor'; rows B01-B12" },
  "floorHeightM":  { "v": 4.0, "tag": "estimated", "how": "count risers x riser height on one flight" },
  "entrances":     { "n": 10, "refs": ["C1 main","C2","C3","A1","E1","E2"], "tag": "verified", "src": "OSM; addr:flats on C1, A1, E1" },
  "wings":         { "A": "NE", "B": "SE tail", "C": "4 central pods + main entrance pod", "D": "SW tail", "E": "NW", "F": "south behind C1", "tag": "estimated" },
  "roomTable":     { "rows": 531, "restrooms": 80, "tag": "verified", "note": "incomplete: no A/B wing rows, a few KML holes (114, 118, 118-A)" },
  "roomDims":      { "tag": "derived", "rule": "raw L x B are metres; area_m2 is authoritative (104 rows miss by ~7%)" },
  "lifts":         { "count": 8, "positions": "missing", "stopMasks": "missing" },
  "stairs":        { "common": 2, "emergency": 3, "positions": "missing" },
  "corridors":     { "widthM": 2.4, "tag": "estimated", "graph": "missing" },
  "interior":      { "roomPolygons": "missing", "doors": "missing", "materials": "missing" }
}
```

## 3. Remaining conflicts (updated)
1. **Room 407**: KML puts 406-410 in a C pod; BioMET guide says A block. Verify on site.
2. **KML holes**: rooms 114, 118, 118-A are in no range. 
3. **OSM typo** "Perl Research Park"; A1's `addr:flats` says 116-157 where the KML says 146-159 (116 is Block C). Fix upstream in OSM later (we are allowed to edit OSM; do it after on-site check).
4. **Counts** (531 / 498 / 55 classrooms / 90 "Class Room" rows): never show a total room count in the UI.
5. **Roof canopies**: tagged `building:part=roof`; we assume entrance canopies, height 5 m `estimated`.
6. Level **B** is partial (gallery, green rooms, VIP room, toilets, electrical). Do not extrude a full basement.

## 4. Capture plan (revised)
Done: Overpass GeoJSON, KML. Still needed, in this order:
1. Ground-floor directory/evacuation plan at E2 and E1 (shows corridor layout of wing E; also lists the **G38-G41** rooms the VIT table omits).
2. E2 corridor: width, E2 to junction, junction to G33/G34/G32/G31 (tape or tiles), which side each door is on, compass bearing of the corridor.
3. Nearest lift panel and stair flight (risers x riser height; floors served).
4. Top-down poster outside PRP (wing layout, scale).
5. GPS screenshots at E2 outside, inside corridor, C1 (drift sample).
6. Lobby signs showing wing letters (confirm A-F naming, settle room 407).

## 5. Architecture
```
data/source/      raw files, never hand-edited (OSM, VIT CSV, wings.json)
scripts/build-data.mjs   raw -> public/data/{world,rooms}.json, fails the build if a known number moves
public/data/      generated, committed so Vercel needs no extra step
src/engine/       pure TypeScript (projection now; snapping, graph, routing next). No React here.
src/world/        react-three-fiber scene (reads data, draws it)
src/ui/           HUD, minimap, floor selector, search, touch stick
src/state/        zustand store + fast mutable refs for per-frame values
```
GPS to 3D: `x = (lon - lon0) * 108,497`, `z = -(lat - lat0) * 110,630` from origin C1 (`src/engine/projection.ts`). Indoor, GPS drifts 5-30 m, so Phase 2 adds corridor snapping and an "I am at room X" tap; floor only from the selector.

## 6. Phases
- **Phase 1 (this branch):** OSM-extruded campus, entrance pins, GTA-style follow camera, WASD + touch stick, minimap with wing tinting, floor selector (G only), room search over 531 rooms, demo teleport, data pipeline with checks, PWA manifest. **Not yet:** indoor floor, GPS, routing.
- **Phase 1b:** pilot floor G of wing E (rooms G31-G37): hand-authored corridor graph from captures 1-2, glowing path from E2 to a room.
- **Phase 2:** wing C ground + first floor, stairs/lifts with stop masks, GPS hybrid + snapping, Nearest Restroom (80 restroom rows already tagged by gender/staff), offline cache.
- **Phase 3:** remaining floors from stacked templates, materials, accessibility routing, on-site QA, upstream OSM fixes.
