// Where a sound is: from its own side, duller far off, behind one and behind a wall, a moment late from a long way
// away, and thrown back by the houses when it is loud. Everything in the hunt that is heard from a place goes through
// here, and so do the cars' engines, which are heard long before the cars are seen.

import { loopNoise, Spatial, type AudioOut } from '../../sfx';

export interface At { x: number; y: number; z: number }

/** The highest frequency (Hz) that comes through from `far` meters off, behind a wall or not, `back` 0 ahead to 1 behind. Pure. */
export function clear(far: number, walled: boolean, back: number): number {
  const air = 19000 / (1 + (far / 55) ** 2);
  return Math.max(260, air * (1 - 0.45 * back) * (walled ? 0.075 : 1));
}
/** How much of it is left after the wall. Pure. */
export const through = (walled: boolean): number => (walled ? 0.55 : 1);
/** Seconds until it gets here: only noticed from far off. Pure. */
export const late = (far: number): number => (far < 14 ? 0 : Math.min(0.5, far / 343));
/** How much higher an engine sounds that comes nearer at `v` m/s (lower as it goes away). Pure. */
export const doppler = (v: number): number => 343 / (343 - Math.max(-60, Math.min(60, v)));

/** A room's answer: `seconds` until it is gone, with the first few walls heard one by one. */
function answer(ctx: BaseAudioContext, seconds: number, walls: number[]): AudioBuffer {
  const n = Math.ceil(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      // Stone keeps the high notes for itself, more of them the longer it goes on.
      low += (Math.random() * 2 - 1 - low) * (0.55 - 0.42 * t);
      d[i] = low * (1 - t) ** 3.2 * Math.min(1, i / (ctx.sampleRate * 0.03)) * 0.5;
    }
    walls.forEach((at, k) => {
      const from = Math.floor((at + c * 0.007 * (k % 2 ? 1 : -1)) * ctx.sampleRate);
      for (let i = 0; i < 260 && from + i < n; i++) d[from + i] += (Math.random() * 2 - 1) * (1 - i / 260) * 0.8 / (k + 1.4);
    });
  }
  return b;
}

/** Engines heard at once. */
const ENGINES = 4;
interface Engine { from: Spatial; dull: BiquadFilterNode; osc: OscillatorNode[]; body: GainNode; tyre: GainNode; hiss: BiquadFilterNode; of: object | null; walled: boolean }
/** What drives: where, how fast, whether it is the player's own, and how loud its engine is (0 a wreck). */
export interface Motor extends At { of: object; speed: number; vx: number; vz: number; own: boolean; gives: number }

export class Ears {
  /** The listener. */
  readonly at = { x: 0, y: 0, z: 0, yaw: 0 };
  /** In the station's hall. */
  inside = false;
  /** Whether something solid stands between the listener and a place. */
  walled: (at: At) => boolean = () => false;
  private echo: { street: ConvolverNode; hall: ConvolverNode } | null = null;
  private out: AudioOut | null = null;
  private engines: Engine[] = [];
  private turn = 0;

  far(at: At): number { return Math.hypot(at.x - this.at.x, at.y - this.at.y, at.z - this.at.z); }

  private back(at: At, far: number): number {
    if (far < 0.5) return 0;
    const ahead = (-(at.x - this.at.x) * Math.sin(this.at.yaw) - (at.z - this.at.z) * Math.cos(this.at.yaw)) / far;
    return Math.max(0, -ahead);
  }

  /** Before anything is heard: the houses' echo is made once for each `out`. */
  open(out: AudioOut): void {
    if (this.out?.ctx === out.ctx) return;
    this.out = out;
    this.engines = [];
    const room = (seconds: number, walls: number[]) => { const c = out.ctx.createConvolver(); c.buffer = answer(out.ctx, seconds, walls); c.connect(out.bus); return c; };
    this.echo = { street: room(1.3, [0.06, 0.11, 0.19]), hall: room(2.2, [0.03, 0.05, 0.08, 0.13]) };
  }

  /**
   * Somewhere to play a sound that is heard from `at`, for `seconds`; `near` is how far off it is as loud as it was
   * made, `loud` how much of it the houses throw back.
   */
  from(out: AudioOut, at: At, seconds: number, near: number, loud: number, bus: AudioNode = out.bus): AudioNode {
    const { ctx } = out, far = this.far(at), walled = far > 1.5 && this.walled(at);
    const s = new Spatial({ ...out, bus }, near, 1.3, 160), dull = ctx.createBiquadFilter(), wait = late(far);
    s.put(at);
    s.input.gain.value = through(walled);
    dull.type = 'lowpass';
    dull.Q.value = 0.3;
    dull.frequency.value = clear(far, walled, this.back(at, far));
    let first: AudioNode = dull, delay: DelayNode | null = null;
    if (wait) { delay = ctx.createDelay(0.6); delay.delayTime.value = wait; delay.connect(dull); first = delay; }
    dull.connect(s.input);
    let send: GainNode | null = null;
    if (loud > 0) {
      send = ctx.createGain();
      // Farther off there is less of the sound itself, and as much of the echo.
      send.gain.value = loud * (this.inside ? 1.5 : 1) * Math.min(1, (near * 1.6) / (near + far * 0.6)) * (walled ? 0.8 : 1);
      dull.connect(send).connect(this.inside ? this.echo!.hall : this.echo!.street);
    }
    window.setTimeout(() => { delay?.disconnect(); dull.disconnect(); send?.disconnect(); s.dispose(); }, (seconds + wait + 0.2) * 1000);
    return first;
  }

  /** The echo alone, of something loud the player does. */
  around(out: AudioOut, loud: number, seconds: number): AudioNode {
    const g = out.ctx.createGain();
    g.gain.value = loud;
    g.connect(this.inside ? this.echo!.hall : this.echo!.street);
    window.setTimeout(() => g.disconnect(), seconds * 1000 + 200);
    return g;
  }

  private engine(out: AudioOut): Engine {
    const { ctx } = out, from = new Spatial(out, 5, 1.25, 160), dull = ctx.createBiquadFilter(), body = ctx.createGain(), tyre = ctx.createGain(), hiss = ctx.createBiquadFilter(), deep = ctx.createBiquadFilter();
    dull.type = deep.type = 'lowpass';
    dull.Q.value = 0.3;
    deep.frequency.value = 520;
    hiss.type = 'bandpass';
    hiss.Q.value = 0.6;
    body.gain.value = tyre.gain.value = 0;
    // Four cylinders: the note itself, the one below it that shakes the bonnet, and a little edge.
    const osc = ([['sawtooth', 0.5], ['triangle', 0.8], ['square', 0.12]] as const).map(([type, level]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = level; o.connect(g).connect(deep); o.start(); return o; });
    deep.connect(body).connect(dull);
    loopNoise(out, 'pink').connect(hiss).connect(tyre).connect(dull);
    dull.connect(from.input);
    from.setLevel(1, 0.01);
    return { from, dull, osc, body, tyre, hiss, of: null, walled: false };
  }

  /** Every frame: the nearest that drive are heard, each by an engine of its own as long as it is among them. */
  drive(out: AudioOut, motors: Motor[], most: number, wet: number): void {
    const t = out.ctx.currentTime, near = motors.map((m) => ({ m, far: this.far(m) })).filter((n) => n.far < 75 && (n.m.gives > 0 || Math.abs(n.m.speed) > 0.5)).sort((a, b) => (b.m.own ? 1 : 0) - (a.m.own ? 1 : 0) || a.far - b.far).slice(0, Math.min(most, ENGINES));
    for (const e of this.engines) if (e.of && !near.some((n) => n.m.of === e.of)) { e.of = null; e.body.gain.setTargetAtTime(0, t, 0.12); e.tyre.gain.setTargetAtTime(0, t, 0.12); }
    this.turn++;
    near.forEach(({ m, far }, i) => {
      let e = this.engines.find((o) => o.of === m.of), fresh = false;
      if (!e) {
        e = this.engines.find((o) => !o.of);
        if (!e) { if (this.engines.length >= Math.min(most, ENGINES)) return; this.engines.push((e = this.engine(out))); }
        e.of = m.of;
        fresh = true;
      }
      if (fresh) e.from.put(m); else e.from.setPosition(m);
      // A wall is looked for a few times a second, one car at a time.
      if (fresh || (this.turn + i * 4) % 14 === 0) e.walled = !m.own && this.walled(m);
      const v = Math.min(1, Math.abs(m.speed) / 14), to = far > 0.5 && !m.own ? -(m.vx * (m.x - this.at.x) + m.vz * (m.z - this.at.z)) / far : 0;
      // Three gears: the note climbs, and drops as it changes up.
      const speed = Math.abs(m.speed), gear = speed < 5 ? speed / 5 : speed < 10.5 ? 0.35 + 0.65 * ((speed - 5) / 5.5) : 0.45 + 0.55 * Math.min(1, (speed - 10.5) / 12);
      const f = (34 + 62 * gear) * doppler(to), k = fresh ? 0.01 : 0.09;
      e.osc.forEach((o, n) => o.frequency.setTargetAtTime(f * [1, 0.5, 2.01][n], t, k));
      const loud = m.own ? 0.42 : 1;
      e.body.gain.setTargetAtTime(m.gives * (0.10 + 0.17 * gear) * loud * through(e.walled), t, 0.12);
      e.hiss.frequency.setTargetAtTime(700 + 1900 * v, t, 0.12);
      e.tyre.gain.setTargetAtTime(v * (0.14 + 0.34 * wet) * loud * through(e.walled), t, 0.12);
      e.dull.frequency.setTargetAtTime(clear(far, e.walled, m.own ? 0 : this.back(m, far)), t, 0.1);
    });
  }

  /** Nothing drives while the game stands still. */
  hush(): void {
    const t = this.out?.ctx.currentTime ?? 0;
    for (const e of this.engines) if (e.of) { e.of = null; e.body.gain.setTargetAtTime(0, t, 0.05); e.tyre.gain.setTargetAtTime(0, t, 0.05); }
  }

  /** How many engines there are, and how many of them run. */
  get running(): [number, number] { return [this.engines.length, this.engines.filter((e) => e.of).length]; }
}
