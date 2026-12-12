"use client";
import { useRef } from "react";
import { input } from "@/state/store";

// On-screen joystick for phones. Writes -1..1 into the shared `input` object that Player reads each frame.
export default function TouchStick() {
  const knob = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const R = 48;
  const move = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const l = Math.hypot(dx, dy); if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
    knob.current!.style.transform = `translate(${dx}px, ${dy}px)`;
    input.x = dx / R; input.y = dy / R;
  };
  const end = () => { input.x = 0; input.y = 0; if (knob.current) knob.current.style.transform = "translate(0,0)"; };
  return (
    <div ref={base} className="stick" onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => e.buttons && move(e)} onPointerUp={end} onPointerCancel={end}>
      <div ref={knob} className="stick-knob" />
    </div>
  );
}
