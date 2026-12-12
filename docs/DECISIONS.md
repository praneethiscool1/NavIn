# Decisions in plain English
Each entry: what we chose, what it costs, and how to defend it.

**Web app (PWA on Vercel), not an APK.** Anyone opens a link, no store approval, one codebase for phone and laptop, HTTPS (which GPS requires) is free. Cost: no background GPS, and iOS asks permission for compass on a button tap.

**Next.js + react-three-fiber.** Next.js gives routing, build and Vercel deploys. react-three-fiber lets us write Three.js scenes as React components, so UI and 3D share one mental model. Cost: the 3D part must load client-side only (no server rendering).

**Data pipeline instead of hard-coding.** Raw files go in `data/source`, a script turns them into small JSON the app reads. If VIT changes a number or someone edits OSM, only the script changes. The script also asserts known facts (areas, 10 entrances, 531 rooms), so wrong data breaks the build instead of misleading a student.

**Local metres from C1, north = -z.** Latitude/longitude are awkward for 3D. On a 300 m campus the Earth is flat enough (centimetre error), so we convert once to metres from the main entrance. Three.js uses -z as "forward", so north is -z and a map drawn from above looks right.

**Do not rotate the world by 8 degrees.** The building is ~8 degrees off north. We keep the world true-north and store the angle, so GPS and OSM data match directly; only indoor floor plans (drawn along the building's own axis) get rotated.

**Per-frame values are plain objects, not React state.** Player position changes 60 times a second. Putting it in React state would re-render the UI each frame. zustand holds slow things (selected room, floor); mutable objects hold fast things.

**KML used for labels only.** The student KML polygons were traced from tilted satellite photos and sit ~23 m off. They are good for "which room numbers belong to which wing", not for geometry. OSM is the geometry source.

**Estimated numbers are labelled.** Floor height 4.0 m, canopy 5 m and neighbour heights are guesses until measured. `heightTag: "estimated"` travels with the data.

**No collision yet.** The character walks through walls in Phase 1. Collision comes with the indoor graph, since corridors define where you may stand.
