// The pistol as numbers: how many shots are left, how steady the hand is, and how long it takes to load. Pure.

export const MAGAZINE = 8;
/** Heard this far off: everyone comes. */
export const LOUD = 75;

export class Gun {
  loaded = 0;
  spare = 0;
  /** Whether there is one at all. */
  owned = false;
  /** How far off the middle a shot may go, in radians: grows with each shot and with walking. */
  spread = 0.004;
  /** Seconds left of loading; 0 when it is not. */
  loading = 0;
  private wait = 0;

  give(shots: number): void {
    this.owned = true;
    const all = this.loaded + this.spare + shots;
    this.loaded = this.loaded || Math.min(MAGAZINE, all);
    this.spare = all - this.loaded;
  }

  /** Pulls the trigger: true if it went off, false for a click or not yet. */
  fire(): boolean {
    if (!this.owned || this.wait > 0 || this.loading > 0 || this.loaded < 1) return false;
    this.loaded--;
    this.wait = 0.2;
    this.spread = Math.min(0.075, this.spread + 0.022);
    return true;
  }

  get ready(): boolean { return this.wait <= 0 && this.loading <= 0; }

  /** True if there is something to load and room for it. */
  reload(): boolean {
    if (this.loading > 0 || !this.spare || this.loaded === MAGAZINE) return false;
    this.loading = 1.5;
    return true;
  }

  /** `speed` of the feet, m/s. True the moment it is loaded. */
  update(dt: number, speed: number): boolean {
    this.wait = Math.max(0, this.wait - dt);
    const calm = 0.004 + Math.min(1, speed / 3.5) * 0.034;
    this.spread += (calm - this.spread) * (1 - Math.exp(-dt * (calm > this.spread ? 9 : 4.5)));
    if (this.loading <= 0) return false;
    this.loading -= dt;
    if (this.loading > 0) return false;
    this.loading = 0;
    const n = Math.min(MAGAZINE - this.loaded, this.spare);
    this.loaded += n;
    this.spare -= n;
    return true;
  }
}
