// The hunt's music, made as it is played: a bed that hums under the street, and what is laid over it, step by step,
// after how near the danger is. It goes silent before the worst of it. `tune` is pure: what is struck at each step.

import { noiseBurst, tone, type AudioOut } from '../../sfx';

/**
 * `dread` the empty street, `near` someone behind, `search` they look for one, `chase` they run, `hush` nothing at all,
 * `fight` the dead are there, `hall` the station's waves, `dawn` when it is over.
 */
export type Mood = 'dread' | 'near' | 'search' | 'chase' | 'hush' | 'fight' | 'hall' | 'dawn';

export type Note =
  | { on: 'key' | 'bass' | 'string' | 'organ'; f: number; volume: number; decay: number }
  | { on: 'drum' | 'tom' | 'tick'; volume: number };

/** Seconds a step takes: a sixteenth, or an eighth where there is time. */
export const STEP: Record<Mood, number> = { dread: 0.5, near: 0.3, search: 0.3, chase: 0.112, hush: 0.25, fight: 0.1175, hall: 0.1175, dawn: 0.42 };
/** How loud the bed is, and how open. */
const BED: Record<Mood, [number, number]> = { dread: [0.05, 170], near: [0.085, 260], search: [0.07, 220], chase: [0.09, 420], hush: [0, 90], fight: [0.07, 340], hall: [0.09, 460], dawn: [0.03, 520] };

/** Notes from D, so many half tones up. */
const at = (n: number) => 73.42 * 2 ** (n / 12);
const LONELY = [12, 20, 15, 19, 13, 12, 22, 19];
const DOWN = [0, 0, -1, 1];
const DRIVE = [0, 0, 3, 0, 1, 0, 3, 5];
const LIGHT = [[0, 7, 16], [5, 12, 21], [7, 14, 23], [0, 7, 16]];

/** What is struck at step `n` in this mood. */
export function tune(mood: Mood, n: number): Note[] {
  const out: Note[] = [], k = n % 16, bar = Math.floor(n / 16);
  switch (mood) {
    // One key now and then, in a room with nobody in it.
    case 'dread':
      if (k === 0 || (k === 10 && bar % 2 === 1)) out.push({ on: 'key', f: at(LONELY[(bar * 2 + (k ? 1 : 0)) % 8]), volume: 0.075, decay: 3.4 });
      break;
    case 'near':
      if (k % 8 === 0) out.push({ on: 'tom', volume: 0.16 });
      if (k % 8 === 3) out.push({ on: 'tom', volume: 0.09 });
      if (k === 4) out.push({ on: 'string', f: at(24 + (bar % 2)), volume: 0.020, decay: 3.6 });
      if (k % 2 === 1) out.push({ on: 'tick', volume: 0.012 });
      break;
    case 'search':
      if (k % 4 === 0) out.push({ on: 'tick', volume: 0.03 });
      if (k === 0) out.push({ on: 'string', f: at(25 - (bar % 3)), volume: 0.022, decay: 4 });
      if (k === 8) out.push({ on: 'key', f: at(13), volume: 0.05, decay: 2.4 });
      break;
    case 'chase':
      if ([0, 6, 10].includes(k)) out.push({ on: 'drum', volume: k ? 0.26 : 0.36 });
      if (k === 4 || k === 12 || (bar % 4 === 3 && k > 12)) out.push({ on: 'tom', volume: 0.22 });
      if (k % 2 === 0) out.push({ on: 'bass', f: at(DRIVE[k / 2] + DOWN[(bar >> 1) % 4]), volume: 0.13, decay: 0.16 });
      else out.push({ on: 'tick', volume: 0.018 });
      if (k === 0 && bar % 2 === 0) out.push({ on: 'string', f: at(24 + [0, 1, 3, 6][(bar >> 1) % 4]), volume: 0.030, decay: 3.2 });
      break;
    case 'fight': case 'hall':
      if ([0, 6, 12].includes(k)) out.push({ on: 'drum', volume: 0.30 });
      if (k === 3 || k === 8 || k === 14) out.push({ on: 'tom', volume: 0.17 });
      if (k % 4 === 0 || k === 10) out.push({ on: 'bass', f: at(DOWN[bar % 4]), volume: 0.13, decay: 0.28 });
      if (k % 2) out.push({ on: 'tick', volume: 0.016 });
      if (mood === 'hall' && k === 0) for (const up of [12, 19, 24]) out.push({ on: 'organ', f: at(up + DOWN[bar % 4]), volume: 0.022, decay: 1.9 });
      break;
    case 'dawn':
      if (k === 0) for (const up of LIGHT[bar % 4]) out.push({ on: 'organ', f: at(up), volume: 0.028, decay: 6 });
      if (k % 4 === 2) out.push({ on: 'key', f: at(LIGHT[bar % 4][(k >> 2) % 3] + 12), volume: 0.045, decay: 2.6 });
      break;
    case 'hush': break;
  }
  return out;
}

export class Music {
  mood: Mood = 'dread';
  /** How much of it there is, 0 to 1. */
  heat = 1;
  private level = 0;
  private now: Mood = 'dread';
  private n = 0;
  private next = 0;
  private graph: { ctx: AudioContext; all: GainNode; bed: GainNode; low: BiquadFilterNode } | null = null;

  /** The bed: two strings a hair apart, a fifth, and the hum below them. */
  private build(out: AudioOut): NonNullable<Music['graph']> {
    const { ctx } = out, all = ctx.createGain(), bed = ctx.createGain(), low = ctx.createBiquadFilter();
    all.gain.value = bed.gain.value = 0;
    low.type = 'lowpass';
    low.frequency.value = 160;
    low.Q.value = 2;
    for (const [f, volume, type] of [[36.71, 1, 'sine'], [73.1, 0.5, 'sawtooth'], [73.75, 0.5, 'sawtooth'], [110.1, 0.22, 'sawtooth']] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.value = volume;
      o.connect(g).connect(low);
      o.start();
    }
    low.connect(bed).connect(all).connect(out.music);
    return { ctx, all, bed, low };
  }

  /** Every real frame while the game runs; `spoken` while someone speaks on the phone. */
  update(out: AudioOut | null, dt: number, spoken: boolean): void {
    if (!out) return;
    if (this.graph?.ctx !== out.ctx) this.graph = this.build(out);
    const { ctx, all, bed, low } = this.graph, t = ctx.currentTime, hush = this.mood === 'hush';
    this.level += ((hush ? 0 : this.heat) - this.level) * Math.min(1, dt * (hush ? 14 : 1.6));
    if (this.mood !== this.now) { this.now = this.mood; this.n = 0; this.next = t + 0.05; }
    const [volume, open] = BED[this.now];
    all.gain.cancelScheduledValues(t);
    all.gain.setTargetAtTime(this.level * (spoken ? 0.5 : 1), t, 0.06);
    // Paused, or the page left: nobody tells it to go on, and it dies away by itself.
    all.gain.setTargetAtTime(0, t + 0.45, 0.25);
    bed.gain.setTargetAtTime(volume, t, hush ? 0.05 : 0.9);
    low.frequency.setTargetAtTime(open * (1 + 0.3 * Math.sin(t * 0.37)), t, 0.5);
    if (this.next < t - 0.3) this.next = t;
    while (this.next < t + 0.12) {
      for (const note of tune(this.now, this.n)) this.strike(out, all, note, Math.max(0, this.next - t));
      this.n++;
      this.next += STEP[this.now];
    }
  }

  private strike(out: AudioOut, to: AudioNode, note: Note, delay: number): void {
    const v = note.volume;
    switch (note.on) {
      case 'key':
        // A piano with felt over the strings, somewhere else in the building.
        tone(out, to, note.f * 2, v, note.decay, { delay, attack: 0.012 });
        tone(out, to, note.f * 4.01, v * 0.22, note.decay * 0.5, { delay, attack: 0.008 });
        noiseBurst(out, to, { type: 'lowpass', frequency: 420, volume: v * 0.5, decay: 0.05, delay, color: 'brown' });
        break;
      case 'bass': tone(out, to, note.f, v, note.decay, { delay, type: 'sawtooth', attack: 0.006 }); tone(out, to, note.f, v, note.decay * 1.2, { delay }); break;
      case 'string': for (const off of [0.994, 1.007]) tone(out, to, note.f * off, v, note.decay, { delay, type: 'sawtooth', attack: note.decay * 0.45 }); break;
      case 'organ': tone(out, to, note.f, v, note.decay, { delay, type: 'triangle', attack: 0.35 }); tone(out, to, note.f * 2, v * 0.4, note.decay, { delay, attack: 0.5 }); break;
      case 'drum': tone(out, to, 78, v, 0.24, { delay, glideTo: 36 }); noiseBurst(out, to, { type: 'lowpass', frequency: 240, volume: v * 0.55, decay: 0.09, delay, color: 'brown' }); break;
      case 'tom': tone(out, to, 118, v, 0.18, { delay, glideTo: 66 }); noiseBurst(out, to, { type: 'bandpass', frequency: 420, volume: v * 0.35, decay: 0.05, delay, color: 'pink' }); break;
      case 'tick': noiseBurst(out, to, { type: 'highpass', frequency: 6200, volume: v, decay: 0.03, delay }); break;
    }
  }
}
