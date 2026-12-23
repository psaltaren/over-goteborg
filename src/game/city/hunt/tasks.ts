// Small things to do for their own sake, one at a time, once the night is over and one plays on. Pure.

import type { How } from './horde';

export type TaskId = 'car' | 'finish' | 'tram' | 'head' | 'canal' | 'parry' | 'unhurt';
/** How many of each; and whether it can be done in the station's hall. */
export const TASKS: Record<TaskId, { n: number; hall: boolean }> = {
  car: { n: 5, hall: false }, finish: { n: 3, hall: true }, tram: { n: 2, hall: false }, head: { n: 4, hall: true },
  canal: { n: 1, hall: false }, parry: { n: 3, hall: true }, unhurt: { n: 1, hall: true },
};

export class Tasks {
  now: TaskId | null = null;
  count = 0;
  done = 0;
  private last: TaskId | null = null;
  private harmed = false;

  constructor(private readonly random: () => number = Math.random) {}

  /** There is always one, and one that can be done here. `armed` with shots to shoot. */
  offer(hall: boolean, armed: boolean): boolean {
    if (this.now && (!hall || TASKS[this.now].hall)) return false;
    const all = (Object.keys(TASKS) as TaskId[]).filter((t) => t !== this.last && (!hall || TASKS[t].hall) && (armed || t !== 'head'));
    this.now = this.last = all[Math.floor(this.random() * all.length)];
    this.count = 0;
    // A round half fought does not count.
    this.harmed = true;
    return true;
  }

  /** Each of these says whether that was the last that was needed. */
  died(how: How): boolean { return this.add(how as string); }
  parried(): boolean { return this.add('parry'); }
  hurt(): void { this.harmed = true; }
  /** A round begins, or is over. */
  begin(): void { this.harmed = false; }
  round(): boolean { return !this.harmed && this.add('unhurt'); }

  private add(what: string): boolean {
    if (!this.now || what !== this.now || ++this.count < TASKS[this.now].n) return false;
    this.done++;
    this.now = null;
    return true;
  }

  clear(): void { this.now = this.last = null; this.count = this.done = 0; }
}
