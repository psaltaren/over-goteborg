// People have bodies: nobody walks through anybody, whoever runs into someone knocks them about, and whoever is struck
// may strike back. Pure: no three.js, so the tests can play it out by themselves.


/** Half a person's width at the shoulders, so two stand this much twice over apart at the least. */
export const GIRTH = 0.31;
/** Running into someone at this speed staggers them, and at this one they go down. */
export const BUMP = 2.6, TACKLE = 5.2;
/** A blow reaches this far, takes this long to land once it is seen coming, and hurts this much. */
export const BLOW = { reach: 1.45, wind: 0.42, damage: 11, guarded: 2 } as const;
/** How near one has to be still for it to land: a fist, and a baton. A step back is enough. */
export const LANDS = { fist: 1.12, baton: BLOW.reach } as const;
/** So many blows and someone goes down. */
export const GRIT = { passer: 5, police: 5, mira: 4 } as const;

/** Someone standing somewhere; `firm` ones give way less (0 gives way fully, 1 not at all). */
export interface Bodied { x: number; z: number; firm: number }

/**
 * Moves everyone apart who stands in someone else, each by their share, never into a wall (`open`); who cannot give way
 * leaves it all to the other. Returns the pairs that touched.
 */
export function apart(all: Bodied[], open: (x: number, z: number) => boolean): Array<[Bodied, Bodied]> {
  const met = once(all, open);
  // Moved out of one they may stand in the next: a few times more settles a heap.
  for (let i = 0; i < 12 && met.length && once(all, open).length; i++);
  return met;
}

function once(all: Bodied[], open: (x: number, z: number) => boolean): Array<[Bodied, Bodied]> {
  const met: Array<[Bodied, Bodied]> = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d >= GIRTH * 2 - 1e-9) continue;
    met.push([a, b]);
    // Exactly in one another: some way or other, the same every time.
    if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
    const ux = dx / d, uz = dz / d;
    const push = (p: Bodied, by: number, way: number): number => {
      if (by <= 0) return 0;
      const x = p.x + ux * by * way, z = p.z + uz * by * way;
      if (!open(x, z)) return 0;
      p.x = x;
      p.z = z;
      return by;
    };
    const over = GIRTH * 2 - Math.hypot(b.x - a.x, b.z - a.z), loose = 2 - a.firm - b.firm || 1;
    const left = over - push(a, (over * (1 - a.firm)) / loose, -1) - push(b, (over * (1 - b.firm)) / loose, 1);
    if (left > 1e-4 && push(b, left, 1) === 0) push(a, left, -1);
    // Whoever walks for themselves slips by to the right, so that two who meet head on do not stay locked.
    for (const [p, way] of [[a, 1], [b, -1]] as const) if (p.firm < 0.5) {
      const x = p.x - uz * way * over * 0.5, z = p.z + ux * way * over * 0.5;
      if (open(x, z)) { p.x = x; p.z = z; }
    }
  }
  return met;
}

/** Someone who may fight: how much more they take, and what they are about to do. */
export class Fighter {
  left: number;
  /** Seconds of anger left: while it lasts they come for whoever struck them. */
  angry = 0;
  /** Seconds since the arm went back; null when it is down. */
  private wind: number | null = null;
  private rest = 0;

  constructor(readonly grit: number, private readonly random: () => number = Math.random) { this.left = grit; }

  /** Struck: true if that was one too many. Some hit back, and the rest had enough at once. */
  struck(brave: number): boolean {
    this.left--;
    // With the arm already back, someone angry often lets go all the same.
    this.through = this.wind !== null && this.angry > 0 && this.left > 0 && this.random() < 0.8;
    if (!this.through) this.wind = null;
    // Once angry they are quicker back at it.
    const was = this.angry > 0;
    this.rest = 0.55;
    if (this.left <= 0) { this.left = this.grit; this.angry = 0; return true; }
    if (this.angry <= 0 && this.random() < brave) this.angry = 14;
    else if (was) this.angry = 14;
    if (this.angry > 0) this.rest = 0.05;
    return false;
  }

  /** Took the last blow without stopping. */
  through = false;

  /** Between two blows. */
  get resting(): boolean { return this.rest > 0.25; }

  /** Has had enough, and comes with fists or whatever is in them. */
  rouse(seconds = 14): void { this.angry = seconds; }
  calm(): void { this.angry = 0; this.wind = null; }

  /** Every frame with how far off the other stands: the moment an arm goes back, and the moment a blow lands. */
  update(dt: number, far: number, able: boolean, lands: number = BLOW.reach): 'wind' | 'land' | null {
    this.angry = Math.max(0, this.angry - dt);
    this.rest = Math.max(0, this.rest - dt);
    if (!able || this.angry <= 0) { this.wind = null; return null; }
    if (this.wind !== null) {
      this.wind += dt;
      if (this.wind < BLOW.wind) return null;
      this.wind = null;
      this.rest = 0.75 + this.random() * 0.9;
      return far < lands ? 'land' : null;
    }
    if (this.rest > 0 || far > BLOW.reach - 0.2) return null;
    this.wind = 0;
    return 'wind';
  }
}

/** Held fast: every jerk loosens the grip, and it closes again; too long and they have what they came for. */
export class Grip {
  hold = 1;
  time = 0;
  jerk(): void { this.hold -= 0.24; }
  update(dt: number): 'loose' | 'lost' | null {
    this.time += dt;
    if (this.hold <= 0) return 'loose';
    this.hold = Math.min(1, this.hold + dt * 0.2);
    return this.time > 3 ? 'lost' : null;
  }
}

