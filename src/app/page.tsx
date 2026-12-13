"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useNav } from "@/state/store";
import { player } from "@/state/store";
import Hud from "@/ui/Hud";
import { useGps } from "@/state/useGps";
import { useCompass } from "@/state/useCompass";

// Three.js needs the browser (WebGL), so the 3D scene is loaded client-side only.
const Scene = dynamic(() => import("@/world/Scene"), { ssr: false });

export default function Home() {
  const setData = useNav((s) => s.setData);
  const ready = useNav((s) => !!s.world);
  const [err, setErr] = useState<string | null>(null);
  useGps();
  useCompass();
  useEffect(() => {
    Promise.all(["world", "rooms", "graph"].map((f) => fetch(`/data/${f}.json`).then((r) => r.json())))
      .then(([w, r, g]) => { player.x = -2; player.z = -8; setData(w, r, g); })
      .catch((e) => setErr(String(e)));
  }, [setData]);
  return (
    <main>
      {err ? <p className="err">Could not load map data: {err}</p> : <Scene />}
      {!ready && !err && <div className="loading"><div className="spin" /><b>NavIn</b><span>Loading Pearl Research Park…</span></div>}
      <Hud />
    </main>
  );
}
