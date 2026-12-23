// What the exchange learns of how one fights. Strike all the time, and they come with their arms up; hide behind one's
// own arms, and they go round. It forgets again. Pure.

export type Lesson = 'arms' | 'flank';
/** Seconds until half of what was seen is forgotten. */
const HALF = 26;

export class Habits {
  private blows = 0;
  private guards = 0;

  blow(): void { this.blows++; }
  guard(): void { this.guards++; }

  update(dt: number): void {
    const k = 0.5 ** (dt / HALF);
    this.blows *= k;
    this.guards *= k;
  }

  /** What they do about it now, if anything. */
  get lesson(): Lesson | null {
    if (this.guards >= 3 && this.guards * 2 > this.blows) return 'flank';
    return this.blows >= 9 && this.blows > this.guards * 4 ? 'arms' : null;
  }

  clear(): void { this.blows = this.guards = 0; }
}
