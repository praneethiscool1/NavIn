"use client";
import { useEffect, useRef } from "react";
import { player, useNav } from "@/state/store";

const SIZE = 168;
export default function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const world = useNav((s) => s.world);

  useEffect(() => {
    if (!world) return;
    const c = ref.current!; const ctx = c.getContext("2d")!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = SIZE * dpr; c.height = SIZE * dpr; ctx.scale(dpr, dpr);
    // Fit the PRP outline (+ margin). North is up (z grows downward on screen, same as our +z = south).
    const out = world.buildings.find((b) => b.role === "prp-outline")!;
    const xs = out.ring.map((p) => p[0]), zs = out.ring.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 50;
    const k = SIZE / span;
    const X = (x: number) => SIZE / 2 + (x - cx) * k, Z = (z: number) => SIZE / 2 + (z - cz) * k;
    const poly = (ring: [number, number][], fill: string, stroke?: string) => {
      ctx.beginPath(); ring.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z)))); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    };
    let raf = 0, last = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 60) return; last = t;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = "#e8efe3"; ctx.fillRect(0, 0, SIZE, SIZE);
      for (const p of world.paths) { if (p.tunnel) continue; ctx.beginPath(); p.points.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z)))); ctx.strokeStyle = p.kind === "road" ? "#b5b7b9" : "#d2c9b4"; ctx.lineWidth = p.kind === "road" ? 2 : 1; ctx.stroke(); }
      for (const b of world.buildings) if (b.role !== "prp-outline" && b.role !== "prp-roof" && b.role !== "prp-body") poly(b.ring, "#d9d5c9", "#b9b5a8");
      poly(out.ring, "#cfd2d6");
      const body = world.buildings.find((b) => b.role === "prp-body"); if (body) poly(body.ring, "#f4f0e8", "#8a8f94");
      ctx.globalAlpha = 0.55; for (const w of world.wings) poly(w.ring, w.color); ctx.globalAlpha = 1;
      for (const e of world.entrances) { ctx.fillStyle = e.kind === "main" ? "#00a8e0" : "#ffb300"; ctx.beginPath(); ctx.arc(X(e.x), Z(e.z), e.ref ? 3 : 1.8, 0, 7); ctx.fill(); if (e.ref) { ctx.fillStyle = "#222"; ctx.font = "9px system-ui"; ctx.fillText(e.ref, X(e.x) + 4, Z(e.z) - 3); } }
      // player arrow: heading 0 = facing +z (south). Screen angle: rotate so arrow points along (sin h, cos h).
      const nv = useNav.getState();
      if (nv.view === "inside") { ctx.fillStyle = "#37474f"; for (const r of nv.rooms) if (r.level === nv.level && r.x !== undefined) { ctx.beginPath(); ctx.arc(X(r.x), Z(r.z!), 1.4, 0, 7); ctx.fill(); } }
      const rt = nv.route;
      if (rt && rt.points.length > 1) {
        ctx.beginPath(); rt.points.forEach((q, i) => (i ? ctx.lineTo(X(q.x), Z(q.z)) : ctx.moveTo(X(q.x), Z(q.z))));
        ctx.strokeStyle = "#00e5ff"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.stroke();
      }
      ctx.save(); ctx.translate(X(player.x), Z(player.z)); ctx.rotate(Math.PI - player.heading);
      ctx.fillStyle = "#1565c0"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.5, 5); ctx.lineTo(0, 2.5); ctx.lineTo(-4.5, 5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.fillStyle = "#444"; ctx.font = "bold 10px system-ui"; ctx.fillText("N", SIZE - 14, 12);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [world]);

  return <canvas ref={ref} className="minimap" style={{ width: SIZE, height: SIZE }} aria-label="Minimap" />;
}
