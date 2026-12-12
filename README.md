# NavIn
3D indoor/outdoor navigation for **Pearl Research Park (PRP), VIT Vellore**. Next.js + react-three-fiber, deployable on Vercel.

Status: **Phase 1 scaffold**. Outdoor campus in 3D (OSM footprint), GTA-style camera, minimap, room search, floor selector. Indoor routing and GPS come next. See [docs/BLUEPRINT.md](docs/BLUEPRINT.md) and [docs/DECISIONS.md](docs/DECISIONS.md).

## Run
```bash
npm install
npm run dev        # http://localhost:3000 (runs on the committed public/data)
npm run data       # rebuild public/data from data/source (also runs in `npm run build`)
npm run build && npm start
```
Controls: WASD move, Shift run, drag to look, Q/E turn, wheel zoom, on-screen stick on phones.

## Data
`data/source/prp.geojson` is OpenStreetMap data (ODbL, (c) OpenStreetMap contributors). `PRP-room-inventory.csv` is extracted from VIT's published room schedule. `wings.json` is transcribed from a student-made Google My Maps. Provenance tags (verified / derived / estimated / missing) are described in the blueprint.


## Status (Phase 2 scaffold)
- Outside view with PRP facade, wing colours and greenery; floor cut-away B-7 with estimated rooms
- Search any of 531 rooms, route from where you stand (any floor), nearest restroom, step-free mode
- GPS mode (needs HTTPS: deploy to Vercel), installable PWA, works offline after first load
- `npm test` runs the engine tests; `npm run data` regenerates `public/data/*`
