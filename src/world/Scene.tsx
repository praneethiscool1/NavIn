"use client";
import { Canvas } from "@react-three/fiber";
import { Sky } from "@react-three/drei";
import { useEffect } from "react";
import { camera as cam, useNav } from "@/state/store";
import Campus from "./Campus";
import Player from "./Player";
import RouteLine from "./RouteLine";

export default function Scene() {
  const world = useNav((s) => s.world);

  // drag to orbit the camera, wheel / pinch-less zoom
  useEffect(() => {
    let down = false, lx = 0, ly = 0;
    const md = (e: PointerEvent) => { if ((e.target as HTMLElement).tagName === "CANVAS") { down = true; lx = e.clientX; ly = e.clientY; } };
    const mm = (e: PointerEvent) => {
      if (!down) return;
      cam.yaw -= (e.clientX - lx) * 0.006;
      if (useNav.getState().camMode === "first") cam.fpPitch = Math.min(1.3, Math.max(-1.3, cam.fpPitch - (e.clientY - ly) * 0.004));
      else cam.pitch = Math.min(1.35, Math.max(0.12, cam.pitch + (e.clientY - ly) * 0.005));
      lx = e.clientX; ly = e.clientY;
    };
    const mu = () => { down = false; };
    const wh = (e: WheelEvent) => { cam.dist = Math.min(60, Math.max(5, cam.dist + e.deltaY * 0.02)); };
    window.addEventListener("pointerdown", md); window.addEventListener("pointermove", mm);
    window.addEventListener("pointerup", mu); window.addEventListener("wheel", wh, { passive: true });
    return () => { window.removeEventListener("pointerdown", md); window.removeEventListener("pointermove", mm); window.removeEventListener("pointerup", mu); window.removeEventListener("wheel", wh); };
  }, []);

  if (!world) return null;
  return (
    <Canvas camera={{ fov: 60, near: 0.1, far: 1500, position: [0, 14, 30] }} dpr={[1, 2]}>
      <color attach="background" args={["#cfe3f2"]} />
      <fog attach="fog" args={["#cfe3f2", 120, 600]} />
      <Sky sunPosition={[60, 90, 40]} turbidity={4} rayleigh={1.2} />
      <hemisphereLight args={["#ffffff", "#b9d3a4", 0.7]} />
      <ambientLight intensity={1.05} />
      <directionalLight position={[60, 100, 40]} intensity={1.6} />
      <Campus world={world} />
      <RouteLine />
      <Player />
    </Canvas>
  );
}
