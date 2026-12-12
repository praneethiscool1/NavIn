"use client";
import { useEffect } from "react";
import { GpsFilter, distanceFromCampus } from "@/engine/gps";
import { latLonToLocal } from "@/engine/projection";
import { gpsPos, useNav } from "./store";

// Starts the phone's GPS only while GPS mode is on. Needs HTTPS (Vercel) or localhost, and the user's permission.
export function useGps() {
  const mode = useNav((s) => s.mode);
  const world = useNav((s) => s.world);
  useEffect(() => {
    if (mode !== "gps" || !world) { gpsPos.valid = false; return; }
    if (!("geolocation" in navigator)) { useNav.getState().setGps({ status: "unavailable" }); return; }
    const filter = new GpsFilter();
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const [x, z] = latLonToLocal(world, p.coords.latitude, p.coords.longitude);
        const est = filter.update({ x, z, accuracy: p.coords.accuracy, t: p.timestamp });
        if (!est) return;
        const far = distanceFromCampus(est.x, est.z);
        gpsPos.x = est.x; gpsPos.z = est.z; gpsPos.valid = far < 400; // beyond 400 m we do not teleport the character
        useNav.getState().setGps({ status: far < 400 ? "ok" : "far", accuracy: Math.round(est.accuracy), distM: Math.round(far) });
      },
      (e) => useNav.getState().setGps({ status: e.code === 1 ? "denied" : "unavailable" }),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    return () => { navigator.geolocation.clearWatch(id); gpsPos.valid = false; };
  }, [mode, world]);
}
