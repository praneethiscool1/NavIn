"use client";
import { useMemo, useState } from "react";
import { useNav } from "@/state/store";
import { routeToNearestRestroom, routeToRoom } from "@/state/actions";
import type { Room } from "@/engine/types";
import Minimap from "./Minimap";
import TouchStick from "./TouchStick";

function FloorSelector() {
  const { world, level, setLevel } = useNav();
  if (!world) return null;
  return (
    <div className="floors" role="group" aria-label="Floor selector">
      {[...world.levels].reverse().map((l) => (
        <button key={l.index} className={l.index === level ? "on" : ""} onClick={() => setLevel(l.index)} title={l.name}>{l.label}</button>
      ))}
    </div>
  );
}

function Search() {
  const { rooms, world, select, selected, flyTo } = useNav();
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return rooms.filter((r) => r.label.toLowerCase().includes(s) || (r.use ?? "").toLowerCase().includes(s) || (r.school ?? "").toLowerCase().includes(s)).slice(0, 8);
  }, [q, rooms]);

  // "Fly to" = demo teleport to the entrance nearest this room's wing. (Real routing is Phase 2.)
  const flyToRoom = (r: Room) => {
    if (!world) return;
    const pods = world.wings.filter((w) => r.podCandidates.includes(w.podId) || w.wing === r.wing);
    const targets = world.entrances.filter((e) => e.ref && (pods.some((p) => p.podId === e.pod)));
    const e = targets[0] ?? world.entrances.find((x) => x.ref === "C1");
    if (e) flyTo(e.x, e.z + 6);
  };

  return (
    <div className="search">
      {selected && (
        <div className="card">
          <b>{selected.label}</b> · {selected.use ?? "—"}
          <div className="muted">
            Floor {selected.levelLabel} · {selected.school ?? "no school listed"} · VIT {selected.vitBlock ?? "block n/a"}
            {selected.areaM2 ? ` · ${selected.areaM2} m²` : ""}
          </div>
          <div className="muted">Wing: {selected.wing ? `${selected.wing} (estimated)` : "unknown"}{selected.kind === "restroom" && selected.gender ? ` · ${selected.gender === "F" ? "Ladies" : "Gents"}${selected.staff ? " (staff)" : ""}` : ""}</div>
          <button onClick={() => routeToRoom(selected)}>Route here</button>
          <button onClick={() => flyToRoom(selected)}>Fly to its entrance (demo)</button>
          <button className="ghost" onClick={() => select(null)}>Close</button>
        </div>
      )}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search room, lab, school… (e.g. G31, toilet, SCOPE)" aria-label="Search rooms" />
      {results.length > 0 && (
        <ul>
          {results.map((r) => (
            <li key={r.id}><button onClick={() => { select(r); setQ(""); }}><b>{r.label}</b> {r.use ?? ""} <span className="muted">{r.levelLabel} · {r.school ?? ""}</span></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RoutePanel() {
  const { route, routeNote, setRoute } = useNav();
  if (!route && !routeNote) return null;
  return (
    <div className="card routecard">
      {route && <div><b>{Math.round(route.lengthM)} m</b> · about {Math.max(1, Math.round(route.lengthM / 1.3 / 60))} min walk{route.usesInferred ? " · includes estimated connector" : ""}{route.usesUnverified ? " · indoor part unverified" : ""}</div>}
      {routeNote && <div className="muted">{routeNote}</div>}
      <button className="ghost" onClick={() => setRoute(null)}>Clear route</button>
    </div>
  );
}

function GpsBar() {
  const { mode, setMode, gps } = useNav();
  const msg: Record<string, string> = {
    idle: "", asking: "Waiting for GPS…", ok: `GPS ±${gps.accuracy} m`, denied: "Location permission denied; allow it in browser settings",
    unavailable: "GPS unavailable on this device", far: `You are ${gps.distM} m from PRP; showing demo spot`,
  };
  return (
    <div className="gpsbar">
      <button className={mode === "gps" ? "on" : ""} onClick={() => setMode(mode === "gps" ? "demo" : "gps")}>{mode === "gps" ? "Use demo mode" : "Use my GPS"}</button>
      {mode === "gps" && <span className="small">{msg[gps.status]}</span>}
      <button onClick={() => routeToNearestRestroom("F")}>Nearest 🚺</button>
      <button onClick={() => routeToNearestRestroom("M")}>Nearest 🚹</button>
    </div>
  );
}

export default function Hud() {
  const { mode, level, world } = useNav();
  const lvl = world?.levels.find((l) => l.index === level);
  return (
    <>
      <header className="brand">
        <strong>NavIn</strong> <span className="muted">Pearl Research Park</span>
        <div className="chip">{mode === "demo" ? "Demo / Free-roam" : "GPS"}</div>
        <div className="muted small">WASD move · Shift run · drag to look · Q/E turn · wheel zoom</div>
      </header>
      <Minimap />
      <FloorSelector />
      {level !== 0 && <div className="toast">Floor {lvl?.label}: indoor map not built yet (pilot floor is G, Phase 1)</div>}
      <GpsBar />
      <RoutePanel />
      <Search />
      <TouchStick />
    </>
  );
}
