"use client";
import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { useNav } from "@/state/store";

// Glowing floor path: a wide soft line under a bright animated dashed line, hovering just above the ground.
export default function RouteLine() {
  const route = useNav((s) => s.route);
  const dash = useRef<{ material: { dashOffset: number } } | null>(null);
  useFrame((_, dt) => { if (dash.current) dash.current.material.dashOffset -= dt * 2; });
  if (!route || route.points.length < 2) return null;
  const pts = route.points.map((p) => [p.x, 0.25, p.z] as [number, number, number]);
  return (
    <group>
      <Line points={pts} color="#00e5ff" lineWidth={9} transparent opacity={0.28} />
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <Line ref={dash as any} points={pts} color="#e0fbff" lineWidth={3} dashed dashSize={1.2} gapSize={0.8} />
    </group>
  );
}
