// The hunt's own sounds, all made here: the blow, the body on the stone, the heart when someone is near, breath, steps
// that are not one's own, and the phone.

import { noiseBurst, tone, type AudioOut } from '../../sfx';
import { Ears } from './ears';

export type Sound = 'hit' | 'crash' | 'fall' | 'splat' | 'whoosh' | 'punch' | 'phone' | 'cuffs' | 'send' | 'sting' | 'low' | 'horn' | 'siren' | 'step' | 'glass' | 'gasp' | 'moan' | 'ring' | 'shot' | 'click' | 'load' | 'shell' | 'clang' | 'bell' | 'crack' | 'crunch' | 'splash' | 'shriek' | 'dressing' | 'parry' | 'third' | 'drag';

/** How far off each is as loud as it was made (4 m for the rest), and how much the houses throw back. */
const CARRIES: Partial<Record<Sound, [number, number]>> = { siren: [34, 0.5], horn: [9, 0.35], shot: [22, 0.9], crash: [8, 0.5], hit: [5, 0.22], shriek: [10, 0.7], glass: [5, 0.25], clang: [5, 0.35], crunch: [5, 0.15], ring: [4, 0.2], moan: [4, 0.25], parry: [4, 0.3], splash: [6, 0.3] };
/** Sounds from places at once: the small ones give way first. */
const MOST = 16;

export class HuntSounds {
  private readonly queue: Array<{ sound: Sound; at?: { x: number; y: number; z: number }; volume: number }> = [];
  private beat = 0;
  private breath = 0;
  readonly ears = new Ears();
  /** When each of those that still sound is over. */
  private readonly over: number[] = [];
  /** How near danger is, 0 to 1: the heart. */
  fear = 0;
  /** How spent the player is, 0 to 1: the breath. */
  spent = 0;

  play(sound: Sound, at?: { x: number; y: number; z: number }, volume = 1): void {
    if (this.queue.length < 24) this.queue.push({ sound, at: at && { x: at.x, y: at.y, z: at.z }, volume });
  }

  update(out: AudioOut | null, dt: number): void {
    if (!out) { this.queue.length = 0; return; }
    this.ears.open(out);
    for (const { sound, at, volume } of this.queue.splice(0)) {
      let to: AudioNode = out.bus;
      if (at) {
        const [near, loud] = CARRIES[sound] ?? [4, 0.08], far = this.ears.far(at), now = out.ctx.currentTime;
        while (this.over.length && this.over[0] < now) this.over.shift();
        // Nobody would hear it, or it would drown in the rest.
        if (sound !== 'siren' && far > near * 14) continue;
        if (this.over.length >= MOST && near <= 4) continue;
        this.over.push(now + 1);
        to = this.ears.from(out, at, sound === 'siren' || sound === 'shot' || sound === 'load' ? 2.8 : 2, near, loud);
      } else if (sound === 'shot') this.make(out, this.ears.around(out, 0.55, 1.5), sound, volume);
      this.make(out, to, sound, volume);
    }
    // Two beats, and a rest that grows shorter the nearer it is.
    this.beat -= dt;
    if (this.fear > 0.05 && this.beat <= 0) {
      this.beat = 1.05 - 0.6 * this.fear;
      const v = 0.10 + 0.34 * this.fear;
      tone(out, out.bus, 58, v, 0.13, { glideTo: 38 });
      tone(out, out.bus, 50, v * 0.75, 0.15, { delay: 0.17, glideTo: 34 });
    }
    this.breath -= dt;
    if (this.spent > 0.25 && this.breath <= 0) {
      this.breath = 1.5 - 0.7 * this.spent;
      noiseBurst(out, out.bus, { type: 'bandpass', frequency: 900, sweepTo: 1500, q: 1.4, volume: 0.03 * this.spent, attack: 0.18, decay: 0.24, color: 'pink' });
      noiseBurst(out, out.bus, { type: 'bandpass', frequency: 1100, sweepTo: 520, q: 1.2, volume: 0.045 * this.spent, attack: 0.1, decay: 0.34, delay: 0.48, color: 'pink' });
    }
  }

  private make(out: AudioOut, to: AudioNode, sound: Sound, v: number): void {
    const burst = (frequency: number, volume: number, decay: number, more: Partial<Parameters<typeof noiseBurst>[2]> = {}) => noiseBurst(out, to, { frequency, volume: volume * v, decay, ...more });
    const note = (f: number, volume: number, decay: number, more: Parameters<typeof tone>[5] = {}) => tone(out, to, f, volume * v, decay, more);
    switch (sound) {
      case 'hit':
        note(82, 0.9, 0.28, { glideTo: 34 });
        burst(420, 0.8, 0.16, { type: 'lowpass', color: 'brown' });
        // Something gives.
        burst(2400, 0.28, 0.025, { q: 3 }); burst(1700, 0.22, 0.03, { q: 4, delay: 0.035 }); burst(3100, 0.14, 0.02, { q: 5, delay: 0.06 });
        break;
      case 'crash':
        burst(900, 0.6, 0.3, { type: 'lowpass', sweepTo: 200, color: 'brown' }); note(180, 0.25, 0.3, { type: 'triangle', glideTo: 90 }); note(410, 0.12, 0.4, { type: 'triangle' });
        break;
      case 'glass': for (let i = 0; i < 7; i++) note(2600 + Math.random() * 3800, 0.05, 0.12 + Math.random() * 0.2, { delay: Math.random() * 0.22 }); break;
      case 'fall': note(70, 0.55, 0.16, { glideTo: 40 }); burst(260, 0.5, 0.13, { type: 'lowpass', color: 'brown' }); burst(1500, 0.06, 0.1, { color: 'pink' }); break;
      case 'splat': burst(1900, 0.10, 0.07, { sweepTo: 500, q: 0.8 }); burst(700, 0.14, 0.09, { sweepTo: 240, q: 2, delay: 0.02 }); break;
      case 'whoosh': burst(500, 0.14, 0.14, { sweepTo: 1500, q: 1.4, attack: 0.05, color: 'pink' }); break;
      case 'punch': note(120, 0.6, 0.1, { glideTo: 55 }); burst(1300, 0.28, 0.05, { q: 1 }); break;
      case 'gasp': burst(900, 0.12, 0.3, { sweepTo: 2100, q: 1.6, attack: 0.12, color: 'pink' }); break;
      case 'phone': for (const d of [0, 0.22]) { note(168, 0.10, 0.13, { type: 'square', delay: d }); note(336, 0.03, 0.12, { delay: d }); } note(1318, 0.045, 0.25, { delay: 0.45 }); note(1760, 0.04, 0.4, { delay: 0.57 }); break;
      case 'cuffs': for (const d of [0, 0.05, 0.1, 0.42, 0.47, 0.52]) burst(3600, 0.26, 0.018, { q: 5, delay: d }); note(2350, 0.08, 0.16, { type: 'triangle', delay: 0.14 }); note(2350, 0.08, 0.2, { type: 'triangle', delay: 0.56 }); break;
      case 'send': note(880, 0.05, 0.1); note(1174, 0.05, 0.2, { delay: 0.08 }); break;
      case 'sting': note(55, 0.35, 2.4, { type: 'sawtooth', attack: 0.3 }); note(58.3, 0.3, 2.4, { type: 'sawtooth', attack: 0.3 }); note(233, 0.05, 2.0, { type: 'triangle', attack: 0.5, glideTo: 220 }); break;
      // The bottom falls out of the street.
      case 'low': note(41, 0.5, 3.2, { attack: 0.08, glideTo: 31 }); note(82.6, 0.14, 2.6, { type: 'triangle', attack: 0.2, glideTo: 61 }); break;
      case 'horn': note(392, 0.22, 0.55, { type: 'sawtooth', attack: 0.02 }); note(494, 0.18, 0.55, { type: 'sawtooth', attack: 0.02 }); break;
      case 'siren': note(440, 0.16, 0.9, { type: 'triangle', attack: 0.1, glideTo: 780 }); note(780, 0.16, 0.9, { type: 'triangle', attack: 0.1, delay: 0.95, glideTo: 440 }); break;
      // A throat that has forgotten what it is for.
      case 'moan': { const f = 74 + Math.random() * 46, d = 0.9 + Math.random() * 0.8; note(f, 0.16, d, { type: 'sawtooth', attack: 0.25, glideTo: f * (0.72 + Math.random() * 0.5) }); note(f * 1.51, 0.05, d * 0.8, { type: 'triangle', attack: 0.3, glideTo: f }); burst(520 + Math.random() * 300, 0.10, d, { sweepTo: 330, q: 3, attack: 0.25, color: 'pink' }); break; }
      case 'ring': for (const d of [0, 0.09, 0.18, 0.55, 0.64, 0.73]) { note(1046, 0.030, 0.07, { type: 'square', delay: d }); note(1318, 0.022, 0.07, { type: 'square', delay: d + 0.045 }); } break;
      case 'shot': burst(1900, 1.5, 0.07, { type: 'lowpass', sweepTo: 420 }); note(150, 1.2, 0.13, { glideTo: 42 }); burst(700, 0.55, 0.5, { type: 'lowpass', sweepTo: 130, color: 'brown', delay: 0.02 }); burst(430, 0.16, 0.9, { type: 'lowpass', sweepTo: 120, color: 'brown', delay: 0.23 }); break;
      case 'click': burst(3200, 0.12, 0.015, { q: 4 }); break;
      case 'load': burst(1500, 0.16, 0.03, { q: 3 }); burst(900, 0.18, 0.05, { q: 3, delay: 0.55 }); burst(2300, 0.2, 0.025, { q: 4, delay: 1.2 }); burst(1300, 0.2, 0.035, { q: 4, delay: 1.31 }); break;
      case 'shell': note(4100 + Math.random() * 900, 0.05, 0.09); note(6200, 0.025, 0.06, { delay: 0.07 }); break;
      // A tram's bell, two strokes, some way off.
      case 'bell': for (const d of [0, 0.42]) { note(1310, 0.13, 1.3, { delay: d, type: 'triangle' }); note(2093, 0.05, 0.8, { delay: d }); } break;
      case 'clang': note(1240, 0.2, 0.35, { type: 'triangle' }); note(2090, 0.1, 0.25); burst(3000, 0.3, 0.03, { q: 1.5 }); break;
      case 'crack': burst(2100, 0.5, 0.03, { q: 2 }); burst(1300, 0.4, 0.045, { q: 2.5, delay: 0.02 }); note(95, 0.8, 0.12, { glideTo: 45 }); break;
      // A wheel over it: weight, and what gives under it.
      case 'crunch': note(58, 1.0, 0.2, { glideTo: 30 }); burst(300, 0.8, 0.14, { type: 'lowpass', color: 'brown' }); for (const d of [0.01, 0.04, 0.075, 0.12]) burst(1100 + Math.random() * 1500, 0.24, 0.025, { q: 3.5, delay: d }); burst(620, 0.2, 0.16, { sweepTo: 210, q: 1.6, delay: 0.05 }); break;
      case 'splash': burst(900, 0.6, 0.35, { sweepTo: 260, q: 0.6 }); burst(2600, 0.22, 0.5, { q: 0.6, delay: 0.06, color: 'pink' }); note(90, 0.4, 0.2, { glideTo: 45 }); break;
      case 'shriek': note(880, 0.16, 1.1, { type: 'sawtooth', attack: 0.12, glideTo: 1480 }); note(934, 0.14, 1.1, { type: 'sawtooth', attack: 0.12, glideTo: 1390 }); burst(2300, 0.22, 1.0, { q: 2.4, attack: 0.15, color: 'pink' }); break;
      case 'dressing': burst(2600, 0.12, 0.16, { sweepTo: 1400, q: 1, color: 'pink' }); note(523, 0.06, 0.16, { delay: 0.12 }); note(784, 0.06, 0.3, { delay: 0.22 }); break;
      case 'third': note(190, 0.5, 0.16, { glideTo: 60 }); burst(1500, 0.4, 0.06, { q: 1.2 }); break;
      case 'parry': note(1660, 0.24, 0.3, { type: 'triangle' }); note(2480, 0.12, 0.22); note(140, 0.6, 0.12, { glideTo: 60 }); burst(3400, 0.3, 0.03, { q: 1.5 }); break;
      // A shoe that is not lifted.
      case 'drag': burst(1500, 0.09, 0.2, { sweepTo: 700, q: 0.8, attack: 0.05, color: 'pink' }); note(80, 0.1, 0.05, { glideTo: 48, delay: 0.17 }); break;
      case 'step': note(88, 0.16, 0.05, { glideTo: 52 }); burst(2100, 0.07, 0.05, { q: 0.7, color: 'pink' }); break;
    }
  }
}
