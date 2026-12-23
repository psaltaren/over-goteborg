// What stands out from the houses' walls: attics with a name on them, balconies, urns, giant columns, great arches,
// pediments, chimneys. Each hangs on the longest wall of its part that faces its way (`Extra.faces`), measured from the
// wall's middle, as a share of its length or in meters. Laid into the square's own stone layer: triangles, no draw calls.

import { Vector3, type Vector2 } from 'three';
import { rgb, scale, type RGB } from '../../gfx/color';
import type { Section } from '../../world/section';
import { STREET_Y } from '../geo';

interface On { /** The way the wall faces: +x west, +z north. */ faces: [number, number]; paint: number }
export type Extra = On & (
  /** A raised piece of wall over the eaves, `wide` meters about the share `at` of the wall (0 the left end). */
  | { kind: 'attic'; at: number; wide: number; high: number; urns?: boolean }
  /** Small balconies with an iron rail at a height, one at each share of the wall. */
  | { kind: 'balconies'; at: number[]; y: number; wide: number; flowers?: boolean }
  /** Columns the height of several storeys at each share of the wall, under a block of entablature. */
  | { kind: 'columns'; at: number[]; from: number; to: number; r: number; square?: boolean }
  /** A ledge with a railing of little pillars all along the eaves, and urns so far apart. */
  | { kind: 'balustrade'; high: number; every: number }
  /** A round-headed opening of glass in a deep frame. */
  | { kind: 'arch'; at: number; wide: number; high: number }
  /** A gable over the eaves: a triangle, or with a stepped and curved outline. */
  | { kind: 'pediment'; at: number; wide: number; high: number; curved?: boolean; over?: number }
  /** A piece of the wall that stands forward the whole way up, so far. */
  | { kind: 'bay'; at: number; wide: number; from: number; to: number; out: number }
  /** A roof over the pavement. */
  | { kind: 'canopy'; at: number; wide: number; y: number; out: number }
  /** Chimneys along the roof's edge, set back from it. */
  | { kind: 'chimneys'; at: number[]; high: number; back: number }
);

/** @param ring the part's walls, facing out to the left of the way round */
export function layExtras(s: Section, ring: Vector2[], eaves: number, extras: Extra[], phone: boolean, evening: boolean): void {
  const pane = rgb(evening ? 0xf0c078 : 0x5b6a70);
  for (const e of extras) {
    let best: { a: Vector2; b: Vector2; len: number } | null = null;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = a.distanceTo(b);
      if (len > (best?.len ?? 0) && (-(b.y - a.y) * e.faces[0] + (b.x - a.x) * e.faces[1]) / len > 0.75) best = { a, b, len };
    });
    if (best) lay(e, best);
  }

  function lay(e: Extra, { a, b, len }: { a: Vector2; b: Vector2; len: number }): void {
    const [dx, dz] = [(b.x - a.x) / len, (b.y - a.y) / len];
    const at = (t: number, h: number, out: number) => new Vector3(a.x + dx * t - dz * out, STREET_Y + h, a.y + dz * t + dx * out);
    const paint = rgb(e.paint);
    /** A block on the wall, open behind: its front, its ends and its top, and from below where that shows. */
    const block = (t0: number, t1: number, h0: number, h1: number, o0: number, o1: number, c: RGB, under = false) => {
      s.lit.quad(at(t0, h0, o1), at(t1, h0, o1), at(t1, h1, o1), at(t0, h1, o1), c);
      s.lit.quad(at(t1, h0, o1), at(t1, h0, o0), at(t1, h1, o0), at(t1, h1, o1), scale(c, 0.85));
      s.lit.quad(at(t0, h0, o0), at(t0, h0, o1), at(t0, h1, o1), at(t0, h1, o0), scale(c, 0.85));
      s.lit.quad(at(t0, h1, o1), at(t1, h1, o1), at(t1, h1, o0), at(t0, h1, o0), scale(c, 1.04));
      if (under) s.lit.quad(at(t0, h0, o0), at(t1, h0, o0), at(t1, h0, o1), at(t0, h0, o1), scale(c, 0.55));
    };
    /** A whole block, seen from behind too. */
    const box = (t0: number, t1: number, h0: number, h1: number, o0: number, o1: number, c: RGB) => {
      block(t0, t1, h0, h1, o0, o1, c);
      s.lit.quad(at(t1, h0, o0), at(t0, h0, o0), at(t0, h1, o0), at(t1, h1, o0), scale(c, 0.8));
    };
    const urn = (t: number, h: number, out: number) => {
      const c = scale(paint, 0.95);
      const w = [0.12, 0.3, 0.05], y = [0, 0.5, 0.95];
      for (let k = 0; k < 2; k++) for (const [ux, uz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        // Four sides, each narrowing to the foot and to the tip.
        const p = (side: number, l: number) => at(t + (ux - uz * side) * w[l], h + y[l], out + (uz + ux * side) * w[l]);
        s.lit.quad(p(-1, k), p(1, k), p(1, k + 1), p(-1, k + 1), c);
        s.lit.quad(p(1, k), p(-1, k), p(-1, k + 1), p(1, k + 1), c);
      }
    };
    switch (e.kind) {
      case 'attic': {
        const m = e.at * len, [t0, t1] = [m - e.wide / 2, m + e.wide / 2];
        box(t0, t1, eaves, eaves + e.high, -0.7, 0.32, paint);
        box(t0 - 0.15, t1 + 0.15, eaves + e.high, eaves + e.high + 0.22, -0.85, 0.5, scale(paint, 1.05));
        if (e.urns) for (const t of [t0 + 0.3, (2 * t0 + t1) / 3, (t0 + 2 * t1) / 3, t1 - 0.3]) urn(t, eaves + e.high + 0.22, -0.15);
        break;
      }
      case 'balconies':
        for (const k of e.at) {
          const m = k * len, [t0, t1] = [m - e.wide / 2, m + e.wide / 2];
          block(t0, t1, e.y - 0.2, e.y, 0, 0.95, paint, true);
          const iron = rgb(0x2f3432);
          for (const h of phone ? [0.95] : [0.5, 0.95]) s.lit.quad(at(t0, e.y + h - 0.06, 0.92), at(t1, e.y + h - 0.06, 0.92), at(t1, e.y + h, 0.92), at(t0, e.y + h, 0.92), iron);
          if (!phone) for (let t = t0; t <= t1 + 0.01; t += 0.3) s.lit.quad(at(t - 0.02, e.y, 0.92), at(t + 0.02, e.y, 0.92), at(t + 0.02, e.y + 0.92, 0.92), at(t - 0.02, e.y + 0.92, 0.92), iron);
          if (e.flowers) block(t0 + 0.15, t1 - 0.15, e.y + 0.72, e.y + 1.02, 0.94, 1.12, rgb(0xb8323c));
        }
        break;
      case 'columns': {
        const ts = e.at.map((k) => k * len), sides = e.square ? 4 : phone ? 6 : 10;
        for (const t of ts) {
          block(t - e.r * 1.35, t + e.r * 1.35, e.from, e.from + 0.7, 0, e.r * 2.6, scale(paint, 0.95), true);
          for (let k = 0; k < sides; k++) {
            const p = (i: number, h: number) => { const g = ((i + (e.square ? 0.5 : 0)) / sides) * Math.PI * 2; return at(t - Math.cos(g) * e.r * (e.square ? 1.2 : 1), h, e.r * 1.3 + Math.sin(g) * e.r * (e.square ? 1.2 : 1)); };
            s.lit.quad(p(k, e.from + 0.7), p(k + 1, e.from + 0.7), p(k + 1, e.to - 0.5), p(k, e.to - 0.5), scale(paint, 0.8 + 0.2 * Math.abs(Math.sin(((k + 0.5) / sides) * Math.PI * 2))));
          }
          block(t - e.r * 1.5, t + e.r * 1.5, e.to - 0.5, e.to, 0, e.r * 2.8, paint, true);
        }
        block(Math.min(...ts) - e.r * 2, Math.max(...ts) + e.r * 2, e.to, e.to + 0.8, 0, e.r * 3, scale(paint, 1.03), true);
        break;
      }
      case 'balustrade': {
        block(0, len, eaves + 0.12, eaves + 0.35, -0.3, 0.3, paint);
        box(0, len, eaves + e.high - 0.2, eaves + e.high, -0.2, 0.2, paint);
        for (let t = 0; t <= len + 0.01; t += len / Math.max(1, Math.round(len / e.every))) {
          box(Math.max(0, t - 0.3), Math.min(len, t + 0.3), eaves + 0.3, eaves + e.high + 0.05, -0.25, 0.25, paint);
          urn(Math.min(len - 0.3, Math.max(0.3, t)), eaves + e.high + 0.05, 0);
        }
        if (!phone) for (let t = 0.6; t < len; t += 0.55) s.lit.quad(at(t - 0.1, eaves + 0.3, 0), at(t + 0.1, eaves + 0.3, 0), at(t + 0.1, eaves + e.high - 0.2, 0), at(t - 0.1, eaves + e.high - 0.2, 0), paint);
        break;
      }
      case 'arch': {
        // The frame of brick in two steps, and the glass set in it.
        const m = e.at * len, r = e.wide / 2, spring = e.high - r, n = phone ? 12 : 20;
        const p = (g: number, q: number, out: number) => at(m - Math.cos(g) * q, Math.max(0, spring) + Math.sin(g) * q * (spring < 0 ? e.high / r : 1), out);
        const ring_ = (q0: number, q1: number, out: number, c: RGB) => {
          for (let k = 0; k < n; k++) {
            const [g, h] = [(k / n) * Math.PI, ((k + 1) / n) * Math.PI];
            s.lit.quad(p(g, q0, out), p(h, q0, out), p(h, q1, out), p(g, q1, out), c);
            s.lit.quad(p(g, q1, out), p(h, q1, out), p(h, q1, 0), p(g, q1, 0), scale(c, 0.9));
          }
          if (spring > 0) for (const side of [-1, 1]) block(Math.min(m + side * q0, m + side * q1), Math.max(m + side * q0, m + side * q1), 0, spring, 0, out, c);
        };
        ring_(r + 0.5, r + 1.1, 0.25, scale(paint, 1.05));
        ring_(r, r + 0.5, 0.14, scale(paint, 0.8));
        if (e.wide < 7 || phone) {
          for (let k = 0; k < n; k++) s.unlit.tri(at(m, Math.max(0, spring), 0.1), p(((k + 1) / n) * Math.PI, r, 0.1), p((k / n) * Math.PI, r, 0.1), pane);
          if (spring > 0) s.unlit.quad(at(m - r, 0, 0.1), at(m + r, 0, 0.1), at(m + r, spring, 0.1), at(m - r, spring, 0.1), pane);
        } else {
          // A hall behind it: brightest over the floor and dimmer up under the vault, a round of light further in, and globes.
          const cols = 24, rows = 8;
          const edge = (t: number) => Math.max(0, spring) + Math.sqrt(Math.max(0, r * r - t * t)) * (spring < 0 ? e.high / r : 1);
          for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
            const [t0, t1] = [-r + (e.wide * i) / cols, -r + (e.wide * (i + 1)) / cols], [h0, h1] = [(e.high * j) / rows, (e.high * (j + 1)) / rows];
            if (h0 >= Math.max(edge(t0), edge(t1))) continue;
            const inner = Math.hypot((t0 + t1) / 2 / r, (h0 + h1) / 2 / e.high), glow = (inner < 0.62 ? 1.12 : inner < 0.76 ? 0.72 : 0.9) * (1.1 - (0.4 * j) / rows);
            s.unlit.quad(at(m + t0, Math.min(h0, edge(t0)), 0.1), at(m + t1, Math.min(h0, edge(t1)), 0.1), at(m + t1, Math.min(h1, edge(t1)), 0.1), at(m + t0, Math.min(h1, edge(t0)), 0.1), scale(pane, glow));
          }
          if (evening) for (const [t, h] of [[-0.42, 0.6], [-0.3, 0.68], [0, 0.72], [0.12, 0.62], [0.4, 0.58]]) s.unlit.quad(at(m + t * r - 0.14, h * e.high - 0.14, 0.12), at(m + t * r + 0.14, h * e.high - 0.14, 0.12), at(m + t * r + 0.14, h * e.high + 0.14, 0.12), at(m + t * r - 0.14, h * e.high + 0.14, 0.12), rgb(0xfff8e6));
        }
        const bar = rgb(0x2e2a28);
        for (let t = -r + e.wide / 8; t < r - 0.1; t += e.wide / 8) {
          const top = Math.max(0, spring) + Math.sqrt(Math.max(0, r * r - t * t)) * (spring < 0 ? e.high / r : 1);
          s.lit.quad(at(m + t - 0.06, 0, 0.13), at(m + t + 0.06, 0, 0.13), at(m + t + 0.06, top, 0.13), at(m + t - 0.06, top, 0.13), bar);
        }
        s.lit.quad(at(m - r, 2.9, 0.13), at(m + r, 2.9, 0.13), at(m + r, 3.1, 0.13), at(m - r, 3.1, 0.13), bar);
        break;
      }
      case 'pediment': {
        const m = e.at * len, w = e.wide / 2, y = e.over ?? eaves;
        const line: Array<[number, number]> = e.curved
          ? [[-1, 0], [-1, 0.22], [-0.72, 0.28], [-0.62, 0.55], [-0.4, 0.62], [-0.34, 0.86], [-0.14, 1], [0.14, 1], [0.34, 0.86], [0.4, 0.62], [0.62, 0.55], [0.72, 0.28], [1, 0.22], [1, 0]]
          : [[-1, 0], [0, 1], [1, 0]];
        const p = ([t, h]: [number, number], out: number) => at(m + t * w, y + h * e.high, out);
        for (let k = 0; k + 1 < line.length; k++) {
          const [q, r] = [line[k], line[k + 1]];
          s.lit.tri(at(m, y, 0.3), p(r, 0.3), p(q, 0.3), paint);
          s.lit.tri(at(m, y, -0.3), p(q, -0.3), p(r, -0.3), scale(paint, 0.8));
          s.lit.quad(p(q, 0.5), p(r, 0.5), p(r, -0.4), p(q, -0.4), scale(paint, 1.08));
          s.lit.quad(p(r, 0.5), p(q, 0.5), p([q[0] * 0.94, q[1] * 0.9], 0.5), p([r[0] * 0.94, r[1] * 0.9], 0.5), scale(paint, 1.08));
        }
        break;
      }
      case 'bay': block(e.at * len - e.wide / 2, e.at * len + e.wide / 2, e.from, e.to, 0, e.out, paint, true); break;
      case 'canopy': {
        const m = e.at * len;
        block(m - e.wide / 2, m + e.wide / 2, e.y, e.y + 0.4, 0, e.out, paint, true);
        break;
      }
      case 'chimneys': for (const k of e.at) box(k * len - 0.7, k * len + 0.7, eaves, eaves + e.high, -e.back - 1.1, -e.back, paint);
    }
  }
}
