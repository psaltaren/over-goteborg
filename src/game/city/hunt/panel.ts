// What the hunt shows over the picture: the warning it opens with, how hurt and how afraid the player is, the phone,
// the errand, the stars, and the choice at the end.

import './hunt.css';
import { text } from '../../i18n/text';
import type { Cause } from './body';

const BLOOD_KEY = 'over-goteborg:jakt-blod';

export class Panel {
  private readonly root = document.createElement('div');
  private readonly phone: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly stars: HTMLElement;
  private readonly eye: HTMLElement;
  private readonly turbo: HTMLElement;
  private readonly card: HTMLElement;
  private readonly life: HTMLElement;
  private readonly dead: HTMLElement;
  private phoneTimer = 0;
  private shownStars = '';
  blood = true;

  constructor(parent: HTMLElement) {
    try { this.blood = localStorage.getItem(BLOOD_KEY) !== 'off'; } catch { /* On. */ }
    this.root.className = 'hunt';
    this.root.innerHTML = '<div class="hunt-fear"></div><div class="hunt-hurt"></div><div class="hunt-side"><div class="hunt-life" role="meter" aria-valuemin="0" aria-valuemax="100"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.5 2 12 2 8a5.2 5.2 0 0 1 10-2 5.2 5.2 0 0 1 10 2c0 4-3 7.5-10 13z"/></svg><i><b></b></i></div><div class="hunt-breath"><b></b></div><div class="hunt-goal" hidden></div><div class="hunt-task" hidden></div><div class="hunt-lures" hidden></div><div class="hunt-grade" role="status" hidden><b></b><span></span></div></div><div class="hunt-stars" role="img" hidden></div><div class="hunt-phone" role="status"><b><span></span><i class="hunt-wave" aria-hidden="true"><u></u><u></u><u></u></i><time></time></b><p></p></div><div class="hunt-eye" hidden></div><div class="hunt-sight" hidden></div><div class="hunt-gun" hidden><b></b> <span></span></div><div class="hunt-turbo" hidden><span></span><i><b></b></i></div><div class="hunt-held" hidden><span></span><i><b></b></i></div><div class="hunt-call" hidden><span></span><i><b></b></i></div><button type="button" class="hunt-mute"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4.5v-15L7 9z"/><path class="on" d="M15.5 8.5a5 5 0 0 1 0 7M18 5.5a9 9 0 0 1 0 13"/><path class="off" d="m16 9.5 5 5m0-5-5 5"/></svg><kbd>M</kbd></button><button type="button" class="hunt-mute hunt-ask" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm1 3v2h2V9zm4 0v2h2V9zm4 0v2h2V9zm4 0v2h2V9zM7 13v2h10v-2z"/></svg><kbd></kbd></button><dl class="hunt-keys" hidden></dl><div class="hunt-dead" role="status"><h2></h2><p></p></div><div class="hunt-card" role="dialog" aria-modal="true" hidden><div></div></div>';
    parent.append(this.root);
    const at = (name: string) => this.root.querySelector<HTMLElement>(`.hunt-${name}`)!;
    [this.phone, this.goal, this.stars, this.eye, this.turbo, this.card, this.life, this.dead] = ['phone', 'goal', 'stars', 'eye', 'turbo', 'card', 'life', 'dead'].map(at);
    this.life.setAttribute('aria-label', text.jakt.health);
  }

  /** How hurt and how afraid, 0 to 1 each. */
  feel(hurt: number, fear: number): void {
    this.root.style.setProperty('--hurt', hurt.toFixed(2));
    this.root.style.setProperty('--fear', fear.toFixed(2));
  }

  /** Health, 0 to 100, and breath, 0 to 1 (seen only when some is spent). */
  setLife(health: number, breath: number): void {
    const n = String(Math.ceil(health));
    if (this.life.getAttribute('aria-valuenow') !== n) this.life.setAttribute('aria-valuenow', n);
    this.root.style.setProperty('--life', (health / 100).toFixed(3));
    this.root.style.setProperty('--breath', breath.toFixed(2));
    this.life.classList.toggle('is-low', health < 30);
    this.life.classList.toggle('is-mid', health >= 30 && health < 60);
    this.root.classList.toggle('is-spent', breath < 0.97);
  }

  /** The phone back in the pocket: there is something else to look at. */
  pocket(): void { window.clearTimeout(this.phoneTimer); this.phone.classList.remove('is-on'); }

  /** Someone speaks on the phone. */
  setSpeaking(on: boolean): void { this.phone.classList.toggle('is-speaking', on); }

  /** The sound's button: `key` turns it too. */
  mute(then: () => void): void {
    const b = this.root.querySelector<HTMLButtonElement>('.hunt-mute')!;
    b.setAttribute('aria-label', text.jakt.sound);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); then(); b.blur(); });
  }
  setSound(on: boolean, key: string): void {
    const b = this.root.querySelector<HTMLButtonElement>('.hunt-mute')!;
    if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
    if (b.lastElementChild!.textContent !== key) b.lastElementChild!.textContent = key;
  }

  /** The button for the list of what the keys do, and the list. */
  ask(then: () => void): void {
    const b = this.root.querySelector<HTMLButtonElement>('.hunt-ask')!;
    b.setAttribute('aria-label', text.jakt.controls);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); then(); b.blur(); });
  }
  private listed = '';
  setKeys(rows: Array<[string[], string]> | null, key: string): void {
    const now = JSON.stringify([rows, key]);
    if (now === this.listed) return;
    this.listed = now;
    const b = this.root.querySelector<HTMLButtonElement>('.hunt-ask')!, list = this.root.querySelector<HTMLElement>('.hunt-keys')!;
    b.setAttribute('aria-pressed', String(rows !== null));
    b.lastElementChild!.textContent = key;
    list.hidden = !rows;
    list.replaceChildren(...(rows ?? []).map(([keys, does]) => {
      const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.append(...keys.map((k) => Object.assign(document.createElement('kbd'), { textContent: k })));
      dd.textContent = does;
      row.append(dt, dd);
      return row;
    }));
  }

  /** Held by the police: how firmly, 0 to 1, by one or two; null when loose. */
  setHeld(hold: number | null, two = false, key = ''): void {
    const e = this.root.querySelector<HTMLElement>('.hunt-held')!;
    e.hidden = hold === null;
    if (hold === null) return;
    e.style.setProperty('--hold', (1 - hold).toFixed(2));
    e.classList.toggle('is-two', two);
    const label = (two ? text.jakt.holdTwo : text.jakt.hold).replace('{key}', key);
    if (e.firstElementChild!.textContent !== label) e.firstElementChild!.textContent = label;
  }

  /** Whoever rings the police: where in the picture, in per cent, and how far they have come; null when nobody does. */
  setCall(at: { x: number; y: number } | null, done = 0): void {
    const e = this.root.querySelector<HTMLElement>('.hunt-call')!;
    e.hidden = !at;
    if (!at) return;
    if (!e.firstElementChild!.textContent) e.firstElementChild!.textContent = text.jakt.calls;
    e.style.left = `${at.x.toFixed(1)}%`;
    e.style.top = `${at.y.toFixed(1)}%`;
    e.style.setProperty('--done', done.toFixed(2));
  }

  /** Taken by the police: the word itself, over everything. */
  setTaken(on: boolean): void {
    if (on) { this.dead.firstElementChild!.textContent = text.jakt.takenTitle; this.dead.lastElementChild!.textContent = ''; }
    this.dead.classList.toggle('is-taken', on);
    this.dead.classList.toggle('is-on', on);
  }

  /** Killed, and by what; null when one is up again. */
  setDead(why: Cause | null): void {
    if (why) { this.dead.firstElementChild!.textContent = text.jakt.dead.title; this.dead.lastElementChild!.textContent = text.jakt.dead[why]; }
    this.dead.classList.toggle('is-on', why !== null);
  }

  /** The warning before it starts, with the blood to turn off; `from` a place got to before, to go on from. */
  warn(from: string | null, then: (blood: boolean, on: boolean) => void): void {
    const box = this.open(text.jakt.title, text.jakt.warning);
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = this.blood;
    label.append(input, text.jakt.blood);
    box.append(label);
    const begin = (on: boolean) => () => {
      this.blood = input.checked;
      try { localStorage.setItem(BLOOD_KEY, this.blood ? 'on' : 'off'); } catch { /* This time only. */ }
      then(this.blood, on);
    };
    this.button(box, text.jakt.start, begin(false));
    if (from) this.button(box, text.jakt.resume.replace('{place}', from), begin(true));
  }

  /** A choice: the text, and what can be done; gives the number of the one chosen. */
  choose(title: string, body: string, options: string[]): Promise<number> {
    return new Promise((done) => {
      const box = this.open(title, body);
      options.forEach((o, i) => this.button(box, o, () => done(i)));
    });
  }

  private open(title: string, body: string): HTMLElement {
    const box = this.card.firstElementChild as HTMLElement;
    box.replaceChildren();
    const h = document.createElement('h2');
    h.textContent = title;
    box.append(h);
    for (const line of body.split('\n')) { const p = document.createElement('p'); p.textContent = line; box.append(p); }
    this.card.setAttribute('aria-label', title);
    this.card.hidden = false;
    return box;
  }

  private button(box: HTMLElement, label: string, then: () => void): void {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', (e) => { e.stopPropagation(); this.card.hidden = true; then(); });
    box.append(b);
    if (box.querySelectorAll('button').length === 1) b.focus();
  }

  /** Nothing over the picture but the picture, while it is seen how it ended. */
  cinema(on: boolean): void { this.root.parentElement!.classList.toggle('hunt-outro', on); }

  get asking(): boolean { return !this.card.hidden; }

  message(from: string, body: string, clock: string, seconds = 7, mira = false): void {
    this.phone.querySelector('span')!.textContent = from;
    this.phone.querySelector('time')!.textContent = clock;
    this.phone.querySelector('p')!.textContent = body;
    this.phone.classList.toggle('is-mira', mira);
    this.phone.classList.add('is-on');
    window.clearTimeout(this.phoneTimer);
    this.phoneTimer = window.setTimeout(() => this.phone.classList.remove('is-on'), seconds * 1000);
  }

  setGoal(goal: string): void {
    this.goal.hidden = !goal;
    if (this.goal.textContent !== goal) this.goal.textContent = goal;
  }

  private line(name: 'task' | 'lures', label: string): void {
    const e = this.root.querySelector<HTMLElement>(`.hunt-${name}`)!;
    e.hidden = !label;
    if (e.textContent !== label) e.textContent = label;
  }
  /** Something small to do besides; and the phones there are to throw. */
  setTask(label: string): void { this.line('task', label); }
  setLures(label: string): void { this.line('lures', label); }

  private gradeTimer = 0;
  /** What the stretch just done was worth. */
  grade(letter: string, line: string): void {
    const e = this.root.querySelector<HTMLElement>('.hunt-grade')!;
    e.firstElementChild!.textContent = letter;
    e.lastElementChild!.textContent = line;
    e.hidden = false;
    window.clearTimeout(this.gradeTimer);
    this.gradeTimer = window.setTimeout(() => { e.hidden = true; }, 8000);
  }

  /** Whether one is hidden, or seen; null shows nothing. */
  setEye(state: 'hidden' | 'seen' | null): void {
    this.eye.hidden = !state;
    if (!state) return;
    this.eye.classList.toggle('is-seen', state === 'seen');
    const label = text.jakt[state];
    if (this.eye.textContent !== label) this.eye.textContent = label;
  }

  /** The sight while one aims, as wide as a shot may stray, and the shots left; null without a pistol. */
  setGun(g: { loaded: number; spare: number; loading: boolean; aim: boolean; spread: number } | null): void {
    const sight = this.root.querySelector<HTMLElement>('.hunt-sight')!, gun = this.root.querySelector<HTMLElement>('.hunt-gun')!;
    gun.hidden = !g;
    sight.hidden = !g?.aim;
    if (!g) return;
    if (g.aim) sight.style.setProperty('--gap', `${Math.round(6 + g.spread * 520)}px`);
    const key = g.loading ? text.jakt.loading : `${g.loaded}`, rest = g.loading ? '' : `/ ${g.spare}`;
    if (gun.firstElementChild!.textContent !== key) gun.firstElementChild!.textContent = key;
    if (gun.lastElementChild!.textContent !== rest) gun.lastElementChild!.textContent = rest;
    gun.classList.toggle('is-empty', !g.loaded && !g.loading);
  }

  /** What is left of the scooter's burst, 0 to 1; null off the scooter. `hint` says how to use it. */
  setTurbo(charge: number | null, on: boolean, hint: string | null = null): void {
    this.turbo.hidden = charge === null;
    if (charge === null) return;
    this.turbo.classList.toggle('is-on', on);
    this.turbo.style.setProperty('--charge', charge.toFixed(2));
    const span = this.turbo.querySelector('span')!;
    const label = hint ?? text.jakt.turbo;
    this.turbo.classList.toggle('is-ready', hint !== null);
    if (span.textContent !== label) span.textContent = label;
  }

  setStars(n: number, cooling: boolean): void {
    const key = `${n}${cooling}`;
    if (key === this.shownStars) return;
    this.shownStars = key;
    this.stars.hidden = n === 0;
    this.stars.classList.toggle('is-cooling', cooling);
    this.stars.setAttribute('aria-label', text.jakt.stars.replace('{n}', String(n)));
    this.stars.innerHTML = [1, 2, 3].map((i) => `<span class="${i <= n ? 'is-on' : ''}">★</span>`).join('');
  }

  /** The buttons a phone needs that the game has none for. */
  buttons(list: Array<{ is: string; label: string; press(): boolean | void; release?(): void }>, look: (dx: number, dy: number) => void): void {
    const row = document.createElement('div');
    row.className = 'hunt-buttons';
    for (const { is, label, press, release } of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `is-${is}`;
      b.textContent = label;
      // The thumb that strikes turns the view too, without letting go.
      let at: [number, number] | null = null;
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); b.setPointerCapture(e.pointerId); at = [e.clientX, e.clientY]; const on = press(); if (on !== undefined) b.classList.toggle('is-on', on); });
      b.addEventListener('pointermove', (e) => { if (at) { look(e.clientX - at[0], e.clientY - at[1]); at = [e.clientX, e.clientY]; } });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(end, () => { at = null; });
      if (release) for (const end of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(end, release);
      row.append(b);
      this.touch.set(is, b);
    }
    this.root.append(row);
  }
  private readonly touch = new Map<string, HTMLElement>();
  /** Which of them there is a use for now, which are on, and what those say that change. */
  setButtons(use: Record<string, boolean>, on: Record<string, boolean>, says: Record<string, string>): void {
    for (const [is, b] of this.touch) {
      if (b.hidden === use[is]) b.hidden = !use[is];
      if (is in on) b.classList.toggle('is-on', on[is]);
      if (is in says && b.textContent !== says[is]) b.textContent = says[is];
    }
  }
}
