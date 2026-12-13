"use client";
import { useEffect, useMemo, useRef, useState } from "react";

// On-site capture log. Stand somewhere, pick what it is, tap "Log here": saves GPS + compass + floor + your measurement
// with a timestamp (photo time in your gallery matches it). Export as JSON/CSV and put it in D:\Storage\NavIn\captures\.
// Everything stays on this phone (localStorage) until you export.

const SPOTS = [
  "E2 entrance - outside door", "E2 entrance - just inside", "E2 corridor start", "G31 door", "G32 door", "G33 door", "G34 door", "G35-G37 doors",
  "C1 main entrance", "C2 entrance", "C3 entrance", "A1 entrance", "E1 entrance",
  "Lift lobby", "Stairwell (common)", "Stairwell (emergency)", "Restroom entrance", "Wing junction", "Atrium / railing", "Central clock", "Other",
];
const FLOORS = ["B", "G", "1", "2", "3", "4", "5", "6", "7"];

interface Entry { t: string; spot: string; floor: string; lat: number | null; lon: number | null; accM: number | null; headingDeg: number | null; widthM: string; note: string }
const KEY = "navin-capture-v1";

export default function Capture() {
  const [fix, setFix] = useState<{ lat: number; lon: number; acc: number } | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [spot, setSpot] = useState(SPOTS[0]);
  const [floor, setFloor] = useState("G");
  const [width, setWidth] = useState("");
  const [note, setNote] = useState("");
  const [log, setLog] = useState<Entry[]>([]);
  const [gpsErr, setGpsErr] = useState("");
  const ready = useRef(false);

  useEffect(() => { try { const s = localStorage.getItem(KEY); if (s) setLog(JSON.parse(s)); } catch { /* storage blocked: still works, just not saved */ } ready.current = true; }, []);
  useEffect(() => { if (ready.current) try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* ignore */ } }, [log]);
  useEffect(() => {
    if (!("geolocation" in navigator)) { setGpsErr("No GPS on this device"); return; }
    const id = navigator.geolocation.watchPosition((p) => { setFix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }); setGpsErr(""); }, (e) => setGpsErr(e.code === 1 ? "Location permission denied" : "GPS unavailable"), { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, []);
  useEffect(() => {
    const h = (e: DeviceOrientationEvent) => { const w = e as DeviceOrientationEvent & { webkitCompassHeading?: number }; const d = w.webkitCompassHeading ?? (e.absolute && e.alpha !== null ? 360 - e.alpha : null); if (d !== null && d !== undefined) setHeading(Math.round(d)); };
    window.addEventListener("deviceorientationabsolute" as "deviceorientation", h as EventListener, true); window.addEventListener("deviceorientation", h, true);
    return () => { window.removeEventListener("deviceorientationabsolute" as "deviceorientation", h as EventListener, true); window.removeEventListener("deviceorientation", h, true); };
  }, []);
  const askCompass = async () => { const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent; try { await D?.requestPermission?.(); } catch { /* ignore */ } };

  const add = () => setLog((l) => [{ t: new Date().toISOString(), spot, floor, lat: fix?.lat ?? null, lon: fix?.lon ?? null, accM: fix ? Math.round(fix.acc) : null, headingDeg: heading, widthM: width, note }, ...l]);
  const csv = useMemo(() => ["time,spot,floor,lat,lon,accuracy_m,heading_deg,width_m,note", ...log.map((e) => [e.t, e.spot, e.floor, e.lat ?? "", e.lon ?? "", e.accM ?? "", e.headingDeg ?? "", e.widthM, JSON.stringify(e.note)].map((v) => (String(v).includes(",") ? `"${String(v).replace(/"/g, '""')}"` : v)).join(","))].join("\n"), [log]);
  const download = (name: string, text: string, type: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); };

  const box: React.CSSProperties = { display: "block", width: "100%", padding: 10, margin: "6px 0 12px", borderRadius: 8, border: "1px solid #b8c4d0", fontSize: 16, background: "#fff" };
  const btn: React.CSSProperties = { padding: "12px 16px", borderRadius: 10, border: 0, background: "#1565c0", color: "#fff", fontSize: 16, marginRight: 8, cursor: "pointer" };
  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: 16, fontFamily: "system-ui, sans-serif", color: "#14202b", background: "#eef3f8", minHeight: "100vh" }}>
      <h1 style={{ fontSize: 22 }}>NavIn capture log</h1>
      <p style={{ fontSize: 14 }}>
        GPS: {fix ? `${fix.lat.toFixed(6)}, ${fix.lon.toFixed(6)} (±${Math.round(fix.acc)} m)` : gpsErr || "waiting…"} · Compass: {heading === null ? "off" : heading + "°"} <button onClick={askCompass} style={{ marginLeft: 6 }}>enable compass</button>
      </p>
      <label>What is this spot?<select value={spot} onChange={(e) => setSpot(e.target.value)} style={box}>{SPOTS.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label>Floor<select value={floor} onChange={(e) => setFloor(e.target.value)} style={box}>{FLOORS.map((f) => <option key={f}>{f}</option>)}</select></label>
      <label>Measured width / distance (metres, optional)<input inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} style={box} placeholder="e.g. 2.4 corridor width" /></label>
      <label>Note (door side, colours, what the photo shows)<input value={note} onChange={(e) => setNote(e.target.value)} style={box} placeholder="e.g. G31 on left, wooden door, yellow chairs" /></label>
      <button style={btn} onClick={add}>Log here</button>
      <button style={{ ...btn, background: "#2e7d32" }} onClick={() => download("navin-capture.json", JSON.stringify(log, null, 2), "application/json")} disabled={!log.length}>Export JSON</button>
      <button style={{ ...btn, background: "#6a1b9a" }} onClick={() => download("navin-capture.csv", csv, "text/csv")} disabled={!log.length}>Export CSV</button>
      <p style={{ fontSize: 13, color: "#445" }}>Tip: take the photo right after tapping Log; the photo time in your gallery then matches this entry. {log.length} entries saved on this phone.</p>
      <ol style={{ paddingLeft: 18, fontSize: 14 }}>
        {log.map((e, i) => (
          <li key={e.t} style={{ marginBottom: 6 }}>
            <b>{e.spot}</b> · floor {e.floor} · {e.lat !== null ? `${e.lat.toFixed(6)}, ${e.lon!.toFixed(6)} ±${e.accM}m` : "no GPS"}{e.headingDeg !== null ? ` · ${e.headingDeg}°` : ""}{e.widthM ? ` · ${e.widthM} m` : ""}{e.note ? ` · ${e.note}` : ""}
            <button onClick={() => setLog((l) => l.filter((_, j) => j !== i))} style={{ marginLeft: 6 }}>✕</button>
          </li>
        ))}
      </ol>
      <p><a href="/">← back to the map</a></p>
    </main>
  );
}
