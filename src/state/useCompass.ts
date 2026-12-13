"use client";
import { useEffect } from "react";
import { camera, useNav } from "./store";

// Phone compass -> camera heading, so in GPS + first-person mode the view turns as you turn.
// iOS only gives compass data after the user taps and allows it, so enabling is a button press (see Hud).
export async function enableCompass(): Promise<boolean> {
  const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  try {
    if (DOE?.requestPermission) { if ((await DOE.requestPermission()) !== "granted") return false; }
  } catch { return false; }
  useNav.getState().setCompass(true);
  return true;
}

export function useCompass() {
  const on = useNav((s) => s.compass);
  useEffect(() => {
    if (!on) return;
    const h = (e: DeviceOrientationEvent) => {
      const w = e as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const heading = w.webkitCompassHeading ?? (e.absolute && e.alpha !== null ? 360 - e.alpha : null); // degrees clockwise from north
      if (heading === null || heading === undefined) return;
      camera.yaw = -(heading * Math.PI) / 180;
    };
    window.addEventListener("deviceorientationabsolute" as "deviceorientation", h as EventListener, true);
    window.addEventListener("deviceorientation", h, true);
    return () => { window.removeEventListener("deviceorientationabsolute" as "deviceorientation", h as EventListener, true); window.removeEventListener("deviceorientation", h, true); };
  }, [on]);
}
