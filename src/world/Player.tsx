"use client";
import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { camera as cam, gpsPos, input, player, useNav } from "@/state/store";
import { insideSolid } from "@/engine/geometry";

const keys = new Set<string>();
const WALK = 6, RUN = 14; // m/s. Demo speeds are generous so you can cross the 200 m campus quickly.

// GTA-style third-person: WASD moves relative to where the camera looks; the camera trails behind the character.
export default function Player() {
  const mesh = useRef<THREE.Group>(null);
  const lastTeleport = useRef(0);
  const snap = useRef(true); // jump the camera (no easing) on the first frame and after a teleport

  useEffect(() => {
    const dn = (e: KeyboardEvent) => keys.add(e.code);
    const up = (e: KeyboardEvent) => keys.delete(e.code);
    window.addEventListener("keydown", dn); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", dn); window.removeEventListener("keyup", up); };
  }, []);

  useFrame((state, dt) => {
    dt = Math.min(dt, 0.05);
    const tp = useNav.getState().teleport;
    if (tp && tp.n !== lastTeleport.current) { lastTeleport.current = tp.n; player.x = tp.x; player.z = tp.z; snap.current = true; }

    // camera orbit with Q / E
    if (keys.has("KeyQ")) cam.yaw += 1.8 * dt;
    if (keys.has("KeyE")) cam.yaw -= 1.8 * dt;

    let ix = input.x, iz = -input.y; // joystick up = forward
    if (keys.has("KeyW") || keys.has("ArrowUp")) iz += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) iz -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
    const gpsMode = useNav.getState().mode === "gps";
    if (gpsMode) {
      // GPS mode: the character glides to where the phone says you are; keys/stick only turn the camera view.
      if (gpsPos.valid) {
        const dx = gpsPos.x - player.x, dz = gpsPos.z - player.z, d = Math.hypot(dx, dz);
        if (d > 80) { player.x = gpsPos.x; player.z = gpsPos.z; snap.current = true; }
        else if (d > 0.3) { const k = 1 - Math.exp(-dt * 3); player.x += dx * k; player.z += dz * k; player.heading = Math.atan2(dx, dz); }
      }
      ix = 0; iz = 0;
    }
    const len = Math.hypot(ix, iz);
    if (len > 0.05) {
      if (len > 1) { ix /= len; iz /= len; }
      const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
      const fx = -sy, fz = -cy;   // forward (where the camera looks)
      const rx = cy, rz = -sy;    // right
      const vx = fx * iz + rx * ix, vz = fz * iz + rz * ix;
      const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? RUN : WALK;
      player.x += vx * speed * dt; player.z += vz * speed * dt;
      const target = Math.atan2(vx, vz);
      let diff = target - player.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.heading += diff * Math.min(1, dt * 12);
    }
    player.yaw = cam.yaw;
    const st = useNav.getState(), baseY = st.view === "inside" ? st.level * (st.world?.floorHeightM.value ?? 4) : 0;
    player.y += (baseY - player.y) * Math.min(1, dt * 6); // glide up/down when you change floor
    if (mesh.current) { mesh.current.position.set(player.x, player.y, player.z); mesh.current.rotation.y = player.heading; }

    // follow camera (smoothed)
    // Camera collision: if the camera would sit inside a building, pull it closer to the player until it is clear.
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const blds = st.view === "inside" ? [] : st.world?.buildings ?? []; // cut-away view: no walls to bump into
    let d = cam.dist;
    const at = (dist: number) => new THREE.Vector3(player.x + Math.sin(cam.yaw) * cp * dist, player.y + 1.6 + sp * dist, player.z + Math.cos(cam.yaw) * cp * dist);
    let want = at(d);
    while (d > 4 && insideSolid(blds, want.x, want.y, want.z)) { d -= 2; want = at(d); }
    if (snap.current) { state.camera.position.copy(want); snap.current = false; }
    else state.camera.position.lerp(want, 1 - Math.exp(-dt * 10));
    state.camera.lookAt(player.x, player.y + 1.4, player.z);
  });

  return (
    <group ref={mesh}>
      <mesh position={[0, 0.9, 0]}>
        <capsuleGeometry args={[0.35, 1.0, 4, 12]} />
        <meshStandardMaterial color="#1565c0" />
      </mesh>
      <mesh position={[0, 1.55, 0.28]}>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color="#fff" emissive="#fff" emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}
