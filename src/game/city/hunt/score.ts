// How well a stretch of the night went: the time it took, what it cost, and how many of the blows and shots met
// anything. Pure.

export type Leg = 'brunn' | 'station' | 'wave1' | 'wave2' | 'wave3';
export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';
export interface Result { leg: Leg; grade: Grade; seconds: number; harm: number; aim: number | null }

/** Seconds a good run takes. */
const PAR: Record<Leg, number> = { brunn: 85, station: 155, wave1: 55, wave2: 55, wave3: 60 };
const step = (ok: boolean, fair: boolean): number => (ok ? 2 : fair ? 1 : 0);
export const better = (a: Grade, b: Grade | undefined): boolean => b === undefined || a < b;

export class Score {
  leg: Leg | null = null;
  private seconds = 0;
  private harm = 0;
  private tried = 0;
  private met = 0;
  private deaths = 0;
  /** The police had one: no better than a C until the next is done. */
  private taken = false;
  /** Those done with so far, in order. */
  readonly results: Result[] = [];

  /** On to another stretch; gives what the one before was worth. */
  to(leg: Leg | null): Result | null {
    if (leg === this.leg) return null;
    const was = this.leg ? this.result() : null;
    if (was) {
      // Done over after an arrest: only the last time counts.
      const again = this.results.findIndex((r) => r.leg === was.leg);
      if (again >= 0) this.results.splice(again);
      this.results.push(was);
      this.taken = false;
    }
    this.leg = leg;
    this.seconds = this.harm = this.tried = this.met = this.deaths = 0;
    return was;
  }

  update(dt: number): void { if (this.leg) this.seconds += dt; }
  hurt(much: number): void { this.harm += much; }
  died(): void { this.deaths++; }
  /** Taken by the police: what was begun is not done, and counts for less when it is. */
  arrest(): void { this.leg = null; this.taken = true; }
  /** A blow struck or a shot fired, and whether it met one of them. */
  struck(): void { this.tried++; }
  hit(): void { this.met = Math.min(this.tried, this.met + 1); }

  private result(): Result {
    const leg = this.leg!, aim = this.tried < 3 ? null : this.met / this.tried;
    const sum = step(this.seconds <= PAR[leg], this.seconds <= PAR[leg] * 1.7) + step(this.harm <= 15, this.harm <= 50) + (aim === null ? 2 : step(aim >= 0.7, aim >= 0.45)) - this.deaths;
    return { leg, grade: (['E', 'E', 'D', 'C', 'C', 'B', 'A'] as const)[Math.max(0, this.taken ? Math.min(4, sum) : sum)], seconds: this.seconds, harm: this.harm, aim };
  }

  clear(): void { this.leg = null; this.taken = false; this.results.length = 0; }
}
