"use client";
import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { camera as cam, gpsPos, input, player, useNav } from "@/state/store";
import { insideSolid, pointInPolygon } from "@/engine/geometry";
import { roomWalls, type Rect } from "./geo";

const keys = new Set<string>();
const WALK = 6, RUN = 14;      // third-person demo speeds (m/s): generous so you can cross the 200 m campus quickly
const FP_WALK = 1.9, FP_RUN = 5; // first-person: a brisk human walk, and a jog
const EYE = 1.65, RADIUS = 0.35; // metres: eye height and body radius, real human scale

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

  // Real walls: outside you cannot walk through the building; inside you stay within its footprint and cannot walk
  // through room blocks. Each axis is tried separately so you slide along walls instead of sticking to them.
  const walls = useRef<Rect[]>([]), wallsKey = useRef(NaN), wallsRooms = useRef<unknown>(null);
  const blocked = (x: number, z: number) => {
    const st = useNav.getState(), w = st.world; if (!w) return false;
    if (st.view === "outside") return w.buildings.some((b) => (b.role === "prp-body" || b.role === "annex" || b.role === "mgb" || b.role === "construction" || b.role === "other") && b.heightM > 2 && b.baseM < 1 && pointInPolygon(x, z, b.ring));
    const body = w.buildings.find((b) => b.role === "prp-body");
    if (body && ![[0, 0], [RADIUS, 0], [-RADIUS, 0], [0, RADIUS], [0, -RADIUS]].every(([dx, dz]) => pointInPolygon(x + dx, z + dz, body.ring))) return true;
    if (wallsKey.current !== st.level || wallsRooms.current !== st.rooms) {
      wallsKey.current = st.level; wallsRooms.current = st.rooms;
      walls.current = st.rooms.filter((r) => r.level === st.level).flatMap((r) => roomWalls(r));
    }
    for (const q of walls.current) if (Math.abs(x - q.x) < q.hx + RADIUS && Math.abs(z - q.z) < q.hz + RADIUS) return true;
    return false;
  };
  const moveWithCollision = (dx: number, dz: number) => {
    if (!blocked(player.x + dx, player.z)) player.x += dx;
    if (!blocked(player.x, player.z + dz)) player.z += dz;
  };
  const portalCooldown = useRef(0);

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
      const fp = useNav.getState().camMode === "first";
      const run = keys.has("ShiftLeft") || keys.has("ShiftRight");
      const speed = fp ? (run ? FP_RUN : FP_WALK) : run ? RUN : WALK;
      moveWithCollision(vx * speed * dt, vz * speed * dt);
      const target = Math.atan2(vx, vz);
      let diff = target - player.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.heading += diff * Math.min(1, dt * 12);
    }
    // Entrance doors: walk into one from outside to enter the ground floor; walk into one from inside (ground) to step out.
    portalCooldown.current = Math.max(0, portalCooldown.current - dt);
    {
      const st0 = useNav.getState(), w0 = st0.world;
      if (w0 && portalCooldown.current === 0 && st0.mode === "demo" && (st0.view === "outside" || st0.level === 0)) {
        const door = w0.entrances.find((e) => e.ref && Math.hypot(e.x - player.x, e.z - player.z) < 5.5);
        if (door) {
          const pod = w0.wings.find((q) => q.podId === door.pod);
          const c = pod?.clipCentroid ?? [0, 0];
          let ux = c[0] - door.x, uz = c[1] - door.z; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; // unit vector from the door into the wing
          const goingIn = st0.view === "outside";
          const k = goingIn ? 3.2 : -3.2;
          player.x = door.x + ux * k; player.z = door.z + uz * k; snap.current = true; portalCooldown.current = 2;
          if (goingIn) st0.setLevel(0); else st0.setView("outside");
        }
      }
    }
    player.yaw = cam.yaw;
    const st = useNav.getState(), baseY = st.view === "inside" ? st.level * (st.world?.floorHeightM.value ?? 4) : 0;
    player.y += (baseY - player.y) * Math.min(1, dt * 6); // glide up/down when you change floor
    if (mesh.current) { mesh.current.position.set(player.x, player.y, player.z); mesh.current.rotation.y = player.heading; }

    const stc = useNav.getState();
    const cm = state.camera as THREE.PerspectiveCamera;
    const wantFov = stc.camMode === "first" ? 72 : 60;
    if (cm.fov !== wantFov) { cm.fov = wantFov; cm.updateProjectionMatrix(); }
    if (mesh.current) mesh.current.visible = stc.camMode === "third";
    if (stc.camMode === "first") {
      // First person: eyes at 1.65 m, looking where you turned; drag to look, W/S move along the view direction.
      state.camera.position.set(player.x, player.y + EYE, player.z);
      const cp0 = Math.cos(cam.fpPitch);
      state.camera.lookAt(player.x - Math.sin(cam.yaw) * cp0, player.y + EYE + Math.sin(cam.fpPitch), player.z - Math.cos(cam.yaw) * cp0);
      return;
    }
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
