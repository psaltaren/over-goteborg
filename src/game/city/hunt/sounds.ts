// The hunt's own sounds, all made here: the blow, the body on the stone, the heart when someone is near, breath, steps
// that are not one's own, and the phone.

import { noiseBurst, Spatial, tone, type AudioOut } from '../../sfx';

export type Sound = 'hit' | 'crash' | 'fall' | 'splat' | 'whoosh' | 'punch' | 'phone' | 'cuffs' | 'send' | 'sting' | 'horn' | 'siren' | 'step' | 'glass' | 'gasp' | 'moan' | 'ring' | 'shot' | 'click' | 'load' | 'shell' | 'clang' | 'crack' | 'crunch' | 'splash' | 'shriek' | 'dressing' | 'parry' | 'third';

export class HuntSounds {
  private readonly queue: Array<{ sound: Sound; at?: { x: number; y: number; z: number }; volume: number }> = [];
  private beat = 0;
  private breath = 0;
  /** How near danger is, 0 to 1: the heart. */
  fear = 0;
  /** How spent the player is, 0 to 1: the breath. */
  spent = 0;

  play(sound: Sound, at?: { x: number; y: number; z: number }, volume = 1): void {
    if (this.queue.length < 24) this.queue.push({ sound, at: at && { x: at.x, y: at.y, z: at.z }, volume });
  }

/** How much of a fight there is, 0 to 1. */
  fight = 0;
  private pulse = 0;
  private drum = 0;
  private step = 0;

  update(out: AudioOut | null, dt: number): void {
    if (!out) { this.queue.length = 0; return; }
    for (const { sound, at, volume } of this.queue.splice(0)) {
      let to: AudioNode = out.bus;
      if (at) {
        const s = new Spatial(out, sound === 'horn' || sound === 'siren' ? 9 : 4, 1.3, 120);
        s.setPosition(at);
        s.setLevel(1, 0.001);
        window.setTimeout(() => s.dispose(), 2600);
        to = s.input;
      }
      this.make(out, to, sound, volume);
    }
    // Under a fight: low drums, three, three and two.
    this.pulse += (this.fight - this.pulse) * Math.min(1, dt * 0.8);
    this.drum -= dt;
    if (this.pulse > 0.08 && this.drum <= 0) {
      this.drum += 0.235;
      if (this.drum < 0) this.drum = 0.235;
      const k = this.step++ % 16, hard = [0, 3, 6, 8, 11, 14].includes(k);
      if (hard) { tone(out, out.bus, k % 8 === 0 ? 62 : 82, 0.26 * this.pulse, 0.2, { glideTo: 40 }); noiseBurst(out, out.bus, { type: 'lowpass', frequency: 260, volume: 0.13 * this.pulse, decay: 0.09, color: 'brown' }); }
      if (k === 0) tone(out, out.bus, [55, 55, 51.9, 58.3][(this.step >> 4) % 4], 0.07 * this.pulse, 3.6, { type: 'sawtooth', attack: 0.7 });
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
      case 'horn': note(392, 0.22, 0.55, { type: 'sawtooth', attack: 0.02 }); note(494, 0.18, 0.55, { type: 'sawtooth', attack: 0.02 }); break;
      case 'siren': note(440, 0.16, 0.9, { type: 'triangle', attack: 0.1, glideTo: 780 }); note(780, 0.16, 0.9, { type: 'triangle', attack: 0.1, delay: 0.95, glideTo: 440 }); break;
      // A throat that has forgotten what it is for.
      case 'moan': { const f = 74 + Math.random() * 46, d = 0.9 + Math.random() * 0.8; note(f, 0.16, d, { type: 'sawtooth', attack: 0.25, glideTo: f * (0.72 + Math.random() * 0.5) }); note(f * 1.51, 0.05, d * 0.8, { type: 'triangle', attack: 0.3, glideTo: f }); burst(520 + Math.random() * 300, 0.10, d, { sweepTo: 330, q: 3, attack: 0.25, color: 'pink' }); break; }
      case 'ring': for (const d of [0, 0.09, 0.18, 0.55, 0.64, 0.73]) { note(1046, 0.030, 0.07, { type: 'square', delay: d }); note(1318, 0.022, 0.07, { type: 'square', delay: d + 0.045 }); } break;
      case 'shot': burst(1900, 1.5, 0.07, { type: 'lowpass', sweepTo: 420 }); note(150, 1.2, 0.13, { glideTo: 42 }); burst(700, 0.55, 0.5, { type: 'lowpass', sweepTo: 130, color: 'brown', delay: 0.02 }); burst(430, 0.16, 0.9, { type: 'lowpass', sweepTo: 120, color: 'brown', delay: 0.23 }); break;
      case 'click': burst(3200, 0.12, 0.015, { q: 4 }); break;
      case 'load': burst(1500, 0.16, 0.03, { q: 3 }); burst(900, 0.18, 0.05, { q: 3, delay: 0.55 }); burst(2300, 0.2, 0.025, { q: 4, delay: 1.2 }); burst(1300, 0.2, 0.035, { q: 4, delay: 1.31 }); break;
      case 'shell': note(4100 + Math.random() * 900, 0.05, 0.09); note(6200, 0.025, 0.06, { delay: 0.07 }); break;
      case 'clang': note(1240, 0.2, 0.35, { type: 'triangle' }); note(2090, 0.1, 0.25); burst(3000, 0.3, 0.03, { q: 1.5 }); break;
      case 'crack': burst(2100, 0.5, 0.03, { q: 2 }); burst(1300, 0.4, 0.045, { q: 2.5, delay: 0.02 }); note(95, 0.8, 0.12, { glideTo: 45 }); break;
      // A wheel over it: weight, and what gives under it.
      case 'crunch': note(58, 1.0, 0.2, { glideTo: 30 }); burst(300, 0.8, 0.14, { type: 'lowpass', color: 'brown' }); for (const d of [0.01, 0.04, 0.075, 0.12]) burst(1100 + Math.random() * 1500, 0.24, 0.025, { q: 3.5, delay: d }); burst(620, 0.2, 0.16, { sweepTo: 210, q: 1.6, delay: 0.05 }); break;
      case 'splash': burst(900, 0.6, 0.35, { sweepTo: 260, q: 0.6 }); burst(2600, 0.22, 0.5, { q: 0.6, delay: 0.06, color: 'pink' }); note(90, 0.4, 0.2, { glideTo: 45 }); break;
      case 'shriek': note(880, 0.16, 1.1, { type: 'sawtooth', attack: 0.12, glideTo: 1480 }); note(934, 0.14, 1.1, { type: 'sawtooth', attack: 0.12, glideTo: 1390 }); burst(2300, 0.22, 1.0, { q: 2.4, attack: 0.15, color: 'pink' }); break;
      case 'dressing': burst(2600, 0.12, 0.16, { sweepTo: 1400, q: 1, color: 'pink' }); note(523, 0.06, 0.16, { delay: 0.12 }); note(784, 0.06, 0.3, { delay: 0.22 }); break;
      case 'third': note(190, 0.5, 0.16, { glideTo: 60 }); burst(1500, 0.4, 0.06, { q: 1.2 }); break;
      case 'parry': note(1660, 0.24, 0.3, { type: 'triangle' }); note(2480, 0.12, 0.22); note(140, 0.6, 0.12, { glideTo: 60 }); burst(3400, 0.3, 0.03, { q: 1.5 }); break;
      case 'step': note(88, 0.16, 0.05, { glideTo: 52 }); burst(2100, 0.07, 0.05, { q: 0.7, color: 'pink' }); break;
    }
  }
}
