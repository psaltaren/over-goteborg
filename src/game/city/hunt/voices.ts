// The voices: recorded once (`scripts/hunt-voices.ts`), fetched the first time each is needed, and played as they
// would sound, out of the telephone or from where someone stands. The world is turned down a little meanwhile.

import type { AudioOut } from '../../sfx';
import type { At, Ears } from './ears';

interface Said { key: string; at: At | null; age: number; clip: AudioBuffer | null | undefined }

export class Voices {
  private readonly clips = new Map<string, Promise<AudioBuffer | null>>();
  private next: Said[] = [];
  private phone: AudioBufferSourceNode | null = null;
  private street = 0;
  /** The whole street holds its breath. */
  still = false;
  /** Seconds of a line that can still be waited for; after that the moment has passed. */
  private static readonly LATE = 4;

  constructor(private readonly folder: string, private readonly ears: Ears) {}

  /** Whether someone speaks on the phone. */
  get speaking(): boolean { return this.phone !== null; }

  /** A line: on the phone, or from a place in the street. */
  say(key: string, at: At | null = null): void {
    if (at && this.street >= 2) return;
    if (!at) this.next = this.next.filter((s) => s.at);
    this.next.push({ key, at: at && { x: at.x, y: at.y, z: at.z }, age: 0, clip: undefined });
  }

  private load(out: AudioOut, key: string): Promise<AudioBuffer | null> {
    let clip = this.clips.get(key);
    if (!clip) {
      clip = fetch(`${this.folder}/${key}.mp3`).then(async (r) => (r.ok ? out.ctx.decodeAudioData(await r.arrayBuffer()) : null)).catch(() => null);
      this.clips.set(key, clip);
    }
    return clip;
  }

  hush(): void { this.next = []; this.phone?.stop(); this.phone = null; }

  /** Every real frame. */
  update(out: AudioOut | null, dt: number): void {
    // Not a word before there is sound: what was said then is read.
    if (!out) { this.next = []; return; }
    for (const s of [...this.next]) {
      if (s.age === 0) void this.load(out, s.key).then((clip) => { s.clip = clip; });
      s.age += dt;
      // The phone buzzes first.
      if (s.clip && s.age > (s.at ? 0 : 0.75)) { this.next.splice(this.next.indexOf(s), 1); this.play(out, s.clip, s.at); }
      else if (s.clip === null || s.age > Voices.LATE) this.next.splice(this.next.indexOf(s), 1);
    }
    out.hush(this.still ? 0.05 : this.phone ? 0.5 : 1);
  }

  private play(out: AudioOut, clip: AudioBuffer, at: At | null): void {
    const { ctx } = out, from = ctx.createBufferSource();
    from.buffer = clip;
    if (at) {
      const level = ctx.createGain();
      level.gain.value = 1.2;
      from.connect(level).connect(this.ears.from(out, at, clip.duration, 6, 0.3, out.voice));
      this.street++;
      from.onended = () => { this.street--; level.disconnect(); };
    } else {
      this.phone?.stop();
      // As narrow as a telephone.
      const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), level = ctx.createGain();
      low.type = 'highpass'; low.frequency.value = 320;
      high.type = 'lowpass'; high.frequency.value = 3600;
      level.gain.value = 1.15;
      from.connect(low).connect(high).connect(level).connect(out.voice);
      this.phone = from;
      from.onended = () => { level.disconnect(); if (this.phone === from) this.phone = null; };
    }
    from.start();
  }
}
