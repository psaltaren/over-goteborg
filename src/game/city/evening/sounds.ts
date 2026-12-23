// The evening's own sounds, all made here: the scooter's motor and its tyres on wet stone, and the hum of the nearest
// lit name on a wall. The rain, the trams and the bell are the city's (`citySounds.ts`, `audio.ts`).

import { loopNoise, Spatial, type AudioOut } from '../../sfx';
import { STREET_Y } from '../geo';
import { TOP } from './scooter';
import { letters } from '../osm/signs.json';
import { LETTERING } from '../real/looks';

/** The names on the walls: in the middle of each, the way its wall faces. The ones on the roofs hum too high up to hear. */
const HUMMING = LETTERING.flatMap((l, i) => { const [ax, az, bx, bz, nx, nz] = letters[i]; return l.at === 'wall' ? [[(ax + bx) / 2, (az + bz) / 2, nx, nz]] : []; });

/** The hum is heard this near a sign. */
const HUM_REACH = 16;

export class EveningSounds {
  private out: AudioOut | null = null;
  private motor: { osc: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private tyres: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private hum: Spatial | null = null;

  /** @param speed the scooter's, or null on foot; `wet` how wet the street is; `level` how lit the signs are. */
  update(out: AudioOut | null, speed: number | null, wet: number, level: number, x: number, z: number): void {
    if (!out) return;
    if (out !== this.out) this.start(out);
    const t = out.ctx.currentTime;
    const v = Math.min(1, Math.abs(speed ?? 0) / TOP);
    // Higher still in a burst.
    const high = Math.min(2, Math.abs(speed ?? 0) / TOP);
    const motor = this.motor!, tyres = this.tyres!;
    motor.osc.forEach((o, i) => o.frequency.setTargetAtTime([88, 177.4, 531][i] * (0.55 + 1.75 * high), t, 0.06));
    motor.filter.frequency.setTargetAtTime(420 + 1500 * v, t, 0.1);
    motor.gain.gain.setTargetAtTime(speed === null ? 0 : 0.004 + 0.03 * v, t, 0.08);
    tyres.filter.frequency.setTargetAtTime(700 + 2600 * v, t, 0.1);
    tyres.gain.gain.setTargetAtTime(speed === null ? 0 : v * v * (0.03 + 0.09 * wet), t, 0.1);
    let near = HUM_REACH, at: number[] | null = null;
    for (const s of HUMMING) {
      const d = Math.hypot(s[0] - x, s[1] - z);
      if (d < near) { near = d; at = s; }
    }
    if (at) this.hum!.setPosition({ x: at[0] + at[2] * 0.4, y: STREET_Y + 5, z: at[1] + at[3] * 0.4 });
    this.hum!.setLevel(at ? 0.05 * level * (1 - near / HUM_REACH) : 0, 0.3);
  }

  private start(out: AudioOut): void {
    this.out = out;
    const { ctx } = out;
    const gain = (to: AudioNode) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(to); return g; };
    const filter = (type: BiquadFilterType, f: number, to: AudioNode) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.connect(to); return n; };
    const osc = (type: OscillatorType, f: number, level: number, to: AudioNode) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f; g.gain.value = level;
      o.connect(g).connect(to); o.start();
      return o;
    };
    const mg = gain(out.cabin), mf = filter('lowpass', 500, mg);
    this.motor = { gain: mg, filter: mf, osc: [osc('sawtooth', 88, 0.5, mf), osc('triangle', 177, 0.6, mf), osc('sine', 531, 0.35, mf)] };
    const tg = gain(out.cabin), tf = filter('bandpass', 900, tg);
    tf.Q.value = 0.5;
    loopNoise(out, 'pink').connect(tf);
    this.tyres = { gain: tg, filter: tf };
    this.hum = new Spatial(out, 2, 1.2, 40);
    const buzz = filter('lowpass', 900, this.hum.input);
    // Twice the mains' 50 Hz, and its overtones.
    osc('sawtooth', 100, 0.5, buzz);
    osc('square', 200, 0.12, buzz);
  }
}
