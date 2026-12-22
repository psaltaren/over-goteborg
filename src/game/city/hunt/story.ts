// "Sista leveransen", as a string of moments: what the phone says and when, where to go, when the one in the raincoat
// stops following and starts to hunt, and how it can end. Pure: told where everyone is, it answers with what happens.

import type sv from '../../i18n/sv.json';
import { PICKUP } from '../evening/delivery';
import { PLACES, type Pt } from '../geo';
import type { Mood } from './hunter';

export type Message = keyof typeof sv.jakt.msg;
export type Chapter = 'fetch' | 'carry' | 'hunted' | 'label' | 'done' | 'lost';

export type Beat =
  | { do: 'message'; id: Message }
  /** The parcel is taken; the hunter appears; the hunt is on; a safe place to come back to; the label is read. */
  | { do: 'picked' } | { do: 'appear' } | { do: 'chase' } | { do: 'checkpoint' } | { do: 'label' } | { do: 'lose' };

export interface Scene {
  player: Pt;
  /** The hunter's mood; null before they are there. */
  mood: Mood | null;
  /** On foot or wheels and not lying down. */
  up: boolean;
}

/** Domkyrkan's great door, under the porch to the west: clear of the trams at its stop. */
export const DOOR: Pt = [690, -564.2];

/** So many times one can be killed before the story sends someone else. */
export const LIVES = 3;

const off = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export class Story {
  chapter: Chapter = 'fetch';
  deaths = 0;
  /** Seconds since the chapter began, and since the hunter was last shaken off. */
  private time = 0;
  private calm = 0;
  private was: Mood | null = null;
  private readonly said = new Set<Message>();
  private quiet = 0;
  private readonly wait: Message[] = [];

  /** Where to go now. */
  get target(): Pt | null {
    return this.chapter === 'fetch' ? PICKUP : this.chapter === 'carry' || this.chapter === 'hunted' ? DOOR : null;
  }

  private tell(id: Message, now = false): void {
    if (this.said.has(id)) return;
    this.said.add(id);
    if (now) this.wait.unshift(id);
    else this.wait.push(id);
    if (now) this.quiet = 0;
  }

  private go(chapter: Chapter): void { this.chapter = chapter; this.time = 0; }

  /** Killed: a message, and the end when it has happened too often. */
  died(): Beat[] {
    this.deaths++;
    if (this.deaths >= LIVES && this.chapter !== 'done') { this.go('lost'); return [{ do: 'message', id: 'lose' }, { do: 'lose' }]; }
    this.tell('dead');
    return [];
  }

  /** Something outside the story to remark on (the police). */
  remark(id: Message): void { this.tell(id); }

  /** Another try after losing, from the last safe place. */
  retry(): void { this.deaths = 0; this.go('hunted'); this.calm = 0; }

  end(): void { this.go('done'); }

  update(dt: number, s: Scene): Beat[] {
    const out: Beat[] = [];
    this.time += dt;
    this.quiet -= dt;
    const { player } = s;
    if (this.chapter === 'fetch') {
      if (this.time > 1.5) this.tell('start');
      if (s.up && off(player, PICKUP) < 2.4) { this.go('carry'); this.tell('picked', true); out.push({ do: 'picked' }, { do: 'checkpoint' }, { do: 'appear' }); }
    } else if (this.chapter === 'carry') {
      if (this.time > 14 && off(player, PICKUP) > 35) this.tell('follow');
      if ((this.time > 34 && off(player, PICKUP) > 70) || off(player, PICKUP) > 170) {
        this.go('hunted');
        this.tell('chase', true);
        out.push({ do: 'checkpoint' }, { do: 'chase' });
      }
    } else if (this.chapter === 'hunted') {
      const hunted = s.mood === 'chase' || s.mood === 'search';
      this.calm = hunted ? 0 : this.calm + dt;
      if (this.was === 'chase' && s.mood === 'search') this.tell('lost');
      if (this.said.has('lost') && s.mood !== 'chase') {
        if (this.time > 45) this.tell('trail');
        if (this.calm > 12) this.tell('cold');
      }
      if (this.said.has('lost') && s.mood === 'chase' && this.time > 40) this.tell('name');
      if (off(player, PLACES.Brunnsparken) < 60 && !this.passed) {
        this.passed = true;
        this.tell('tracks');
        out.push({ do: 'checkpoint' });
      }
      if (off(player, DOOR) < 330) this.tell('miraHint');
      if (off(player, DOOR) < 150 && !this.close) { this.close = true; this.tell('near'); out.push({ do: 'checkpoint' }); }
      if (s.up && off(player, DOOR) < 3) { this.go('label'); this.tell('door', true); out.push({ do: 'label' }); }
    }
    this.was = s.mood;
    if (this.quiet <= 0 && this.wait.length && this.chapter !== 'lost') {
      out.push({ do: 'message', id: this.wait.shift()! });
      this.quiet = 8.5;
    }
    return out;
  }
  private passed = false;
  private close = false;
}
