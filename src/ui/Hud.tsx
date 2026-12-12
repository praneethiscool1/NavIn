"use client";
import { useMemo, useState } from "react";
import { useNav } from "@/state/store";
import { enableCompass } from "@/state/useCompass";
import { routeToNearestRestroom, routeToRoom } from "@/state/actions";
import type { Room } from "@/engine/types";
import Minimap from "./Minimap";
import TouchStick from "./TouchStick";

function FloorSelector() {
  const { world, level, setLevel, view, setView } = useNav();
  if (!world) return null;
  return (
    <div className="floors" role="group" aria-label="Floor selector">
      <button className={view === "outside" ? "on" : ""} onClick={() => setView("outside")} title="Whole building, outside">Out</button>
      {[...world.levels].reverse().map((l) => (
        <button key={l.index} className={view === "inside" && l.index === level ? "on" : ""} onClick={() => setLevel(l.index)} title={l.name}>{l.label}</button>
      ))}
    </div>
  );
}

function Search() {
  const { rooms, world, select, selected, flyTo, setLevel } = useNav();
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return rooms.filter((r) => r.label.toLowerCase().includes(s) || (r.use ?? "").toLowerCase().includes(s) || (r.school ?? "").toLowerCase().includes(s)).slice(0, 8);
  }, [q, rooms]);

  // Demo teleport: switch to the room's floor cut-away and drop the character at the room (estimated position).
  const flyToRoom = (r: Room) => {
    if (!world || r.x === undefined || r.z === undefined) return;
    setLevel(r.level);
    flyTo(r.doorX ?? r.x, r.doorZ ?? r.z + 5); // stand in the corridor right outside the room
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
          <div className="muted">Wing: {selected.wing ? `${selected.wing} (estimated)` : "unknown"} · position estimated{selected.kind === "restroom" && selected.gender ? ` · ${selected.gender === "F" ? "Ladies" : "Gents"}${selected.staff ? " (staff)" : ""}` : ""}</div>
          <button onClick={() => routeToRoom(selected)}>Route here</button>
          <button onClick={() => flyToRoom(selected)}>Fly to room (demo)</button>
          <button className="ghost" onClick={() => select(null)}>Close</button>
        </div>
      )}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search room, lab, school… (e.g. G31, toilet, SCOPE)" aria-label="Search rooms" />
      {results.length > 0 && (
        <ul>
          {results.map((r) => (
            <li key={r.node ?? r.id}><button onClick={() => { select(r); setQ(""); }}><b>{r.label}</b> {r.use ?? ""} <span className="muted">{r.levelLabel} · {r.school ?? ""}</span></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RoutePanel() {
  const { route, routeNote, routeSteps, setRoute } = useNav();
  if (!route && !routeNote) return null;
  return (
    <div className="card routecard">
      {route && <div><b>{Math.round(route.lengthM)} m</b> · about {Math.max(1, Math.round(route.lengthM / 1.3 / 60))} min walk{route.usesInferred ? " · includes estimated connector" : ""}{route.usesUnverified ? " · indoor part unverified" : ""}{route.usesEstimated ? " · indoor layout estimated" : ""}</div>}
      {routeSteps.length > 0 && <ol className="steps">{routeSteps.map((t, i) => <li key={i}>{t}</li>)}</ol>}
      {routeNote && <div className="muted">{routeNote}</div>}
      <button className="ghost" onClick={() => setRoute(null)}>Clear route</button>
    </div>
  );
}

function GpsBar() {
  const { mode, setMode, gps, stepFree, setStepFree, camMode, setCamMode, compass } = useNav();
  const msg: Record<string, string> = {
    idle: "", asking: "Waiting for GPS…", ok: `GPS ±${gps.accuracy} m`, denied: "Location permission denied; allow it in browser settings",
    unavailable: "GPS unavailable on this device", far: `You are ${gps.distM} m from PRP; showing demo spot`,
  };
  return (
    <div className="gpsbar">
      <button className={mode === "gps" ? "on" : ""} onClick={() => setMode(mode === "gps" ? "demo" : "gps")}>{mode === "gps" ? "Use demo mode" : "Use my GPS"}</button>
      {mode === "gps" && <span className="small">{msg[gps.status]}</span>}
      {mode === "gps" && !compass && <button onClick={() => enableCompass()}>🧭 Use compass</button>}
      <button onClick={() => setCamMode(camMode === "first" ? "third" : "first")}>{camMode === "first" ? "🎮 Third person" : "👁 First person"}</button>
      <button className={stepFree ? "on" : ""} onClick={() => setStepFree(!stepFree)} title="Route via lifts only">♿ Step-free</button>
      <button onClick={() => routeToNearestRestroom("F")}>Nearest 🚺</button>
      <button onClick={() => routeToNearestRestroom("M")}>Nearest 🚹</button>
    </div>
  );
}

export default function Hud() {
  const { mode, level, world, view, camMode } = useNav();
  const lvl = world?.levels.find((l) => l.index === level);
  return (
    <>
      <header className="brand">
        <strong>NavIn</strong> <span className="muted">Pearl Research Park</span>
        <div className="chip">{mode === "demo" ? "Demo / Free-roam" : "GPS"}</div>
        <div className="muted small">{camMode === "first" ? "WASD walk · Shift jog · drag to look · Q/E turn · walk into an entrance to go in" : "WASD move · Shift run · drag to look · Q/E turn · wheel zoom"}</div>
      </header>
      <Minimap />
      <FloorSelector />
      {view === "inside" && <div className="toast">Floor {lvl?.label}: layout is an estimate; corridors and room doors get replaced by measured data</div>}
      <GpsBar />
      <RoutePanel />
      <Search />
      <TouchStick />
    </>
  );
}
