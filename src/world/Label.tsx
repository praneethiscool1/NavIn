"use client";
import { useMemo } from "react";
import * as THREE from "three";

// Text drawn into a small canvas and shown as a camera-facing sprite (no font download, works offline).
// Textures are cached by text+colour so 70 room labels on a floor cost 70 tiny canvases once, not per render.
const cache = new Map<string, THREE.CanvasTexture>();
function tex(text: string, bg: string, fg: string) {
  const key = text + "|" + bg + "|" + fg;
  let t = cache.get(key);
  if (!t) {
    const c = document.createElement("canvas"); c.width = 160; c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = bg; g.beginPath(); g.roundRect(4, 8, 152, 48, 12); g.fill();
    g.fillStyle = fg; let fs = text.length > 6 ? 26 : 34; g.font = `bold ${fs}px system-ui, sans-serif`;
    while (g.measureText(text).width > 140 && fs > 9) { fs -= 1; g.font = `bold ${fs}px system-ui, sans-serif`; }
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, 80, 33);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t);
  }
  return t;
}

export default function Label({ text, y, scale = 6, bg = "#0b1b2b", fg = "#fff" }: { text: string; y: number; scale?: number; bg?: string; fg?: string }) {
  const map = useMemo(() => tex(text, bg, fg), [text, bg, fg]);
  return (
    <sprite position={[0, y, 0]} scale={[scale, scale / 2.5, 1]}>
      <spriteMaterial map={map} depthWrite={false} transparent />
    </sprite>
  );
}
