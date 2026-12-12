// GPS handling: turn noisy phone fixes into a steady position in local metres.
// Why smooth? A phone reports a position plus an `accuracy` radius. Indoors it jumps 5-30 m between fixes.
// We blend each new fix with our previous estimate, trusting precise fixes more than sloppy ones (a 1-D Kalman
// filter on each axis). Fixes that are hopelessly inaccurate are ignored.

export interface RawFix { x: number; z: number; accuracy: number; t: number } // metres from origin, accuracy radius in m, ms
export interface Estimate { x: number; z: number; accuracy: number; t: number }

export interface GpsFilterOptions {
  maxAccuracyM?: number;   // ignore fixes worse than this (default 80)
  walkSpeed?: number;      // m/s of "process noise": how fast a person can really move (default 1.8)
}

export class GpsFilter {
  private est: Estimate | null = null;
  private var2 = 0;
  constructor(private opts: GpsFilterOptions = {}) {}

  get current() { return this.est; }
  reset() { this.est = null; }

  update(f: RawFix): Estimate | null {
    const maxAcc = this.opts.maxAccuracyM ?? 80;
    if (!(f.accuracy > 0) || f.accuracy > maxAcc) return this.est; // too sloppy: keep the old estimate
    const r = f.accuracy * f.accuracy;
    if (!this.est) { this.est = { x: f.x, z: f.z, accuracy: f.accuracy, t: f.t }; this.var2 = r; return this.est; }
    const dt = Math.max(0, (f.t - this.est.t) / 1000), q = (this.opts.walkSpeed ?? 1.8) ** 2 * dt * dt;
    const p = this.var2 + q;           // uncertainty grows while we wait
    const k = p / (p + r);             // 0 = ignore the new fix, 1 = trust it fully
    this.est = { x: this.est.x + k * (f.x - this.est.x), z: this.est.z + k * (f.z - this.est.z), accuracy: Math.sqrt((1 - k) * p), t: f.t };
    this.var2 = (1 - k) * p;
    return this.est;
  }
}

/** How far a GPS position is from the campus origin, for the "you are not at PRP" message. */
export const distanceFromCampus = (x: number, z: number) => Math.hypot(x, z);
