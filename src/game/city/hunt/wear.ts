// What a car takes: every crash and every body it meets costs it something, until it goes no further. Also how it rocks
// on its springs, how bloody it is, and how far its tyres still leave tracks. Pure.

/** Meters a tyre leaves blood after it, once it has gone through some. */
export const TRACKS = 16;

export class Wear {
  /** 100 as it left the works; at 0 it stands. */
  life = 100;
  /** How far the nose is pushed in, 0 to 1, and whether the windscreen has cracked. */
  nose = 0;
  glass = false;
  /** 0 to 1. */
  blood = 0;
  tracks = 0;
  /** On its springs: meters up, and radians nose up and over to the side. */
  heave = 0; pitch = 0; roll = 0;
  private vh = 0; private vp = 0; private vr = 0;

  get dead(): boolean { return this.life <= 0; }
  get smokes(): boolean { return this.life < 45; }
  get bent(): boolean { return this.nose > 0.4 || this.glass; }
  /** What the engine still gives, 0 to 1. */
  get power(): number { return this.dead ? 0 : this.life > 60 ? 1 : 0.6 + 0.4 * (this.life / 60); }

  /** Into something that stands, or another car, `speed` lost at once (m/s). */
  crash(speed: number): void {
    if (speed < 2.5) return;
    // No single crash stops it: the hardest leaves it smoking.
    this.life = Math.max(0, this.life - Math.min(60, (speed - 2.5) * 5));
    this.nose = Math.min(1, this.nose + speed / 22);
    if (speed > 7) this.glass = true;
    this.vp -= Math.min(1.6, speed * 0.12);
  }

  /** Into a body on its feet. */
  ran(speed: number): void {
    const v = Math.abs(speed);
    this.life = Math.max(0, this.life - Math.max(0, v - 3) * 0.55);
    this.nose = Math.min(1, this.nose + v * 0.006);
    // Someone comes up over the bonnet.
    if (v > 13) this.glass = true;
    this.blood = Math.min(1, this.blood + 0.12 + v * 0.014);
    this.vp -= Math.min(0.9, v * 0.05);
  }

  /** A wheel over someone who lies there; `side` 1 or -1, `front` 1 or -1. */
  over(speed: number, side: number, front: number): void {
    const v = Math.min(1, 0.45 + Math.abs(speed) / 16);
    this.vh += 0.75 * v;
    this.vr += side * 0.7 * v;
    this.vp += front * 0.5 * v;
    this.blood = Math.min(1, this.blood + 0.05);
    this.tracks = TRACKS;
  }

  update(dt: number): void {
    const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vh += (-160 * this.heave - 9 * this.vh) * h; this.heave += this.vh * h;
      this.vp += (-120 * this.pitch - 8 * this.vp) * h; this.pitch += this.vp * h;
      this.vr += (-120 * this.roll - 8 * this.vr) * h; this.roll += this.vr * h;
    }
  }
}
