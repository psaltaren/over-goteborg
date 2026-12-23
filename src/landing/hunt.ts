// The start page of `?jakt`, "Sista leveransen": a picture from the game with who you are and the way in, what to do in
// three lines, and the keys and the advice behind "show more". Its own chunk, so the ordinary page does not carry it.

import './hunt.css';
import en from '../i18n/en.json';
import sv from '../i18n/sv.json';

const text = (document.documentElement.lang === 'en' ? en : sv).hunt;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...inside: Array<Node | string>): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...inside);
  return e;
}

function section(id: string, title: string, ...inside: Node[]): HTMLElement {
  const h = el('h2', '', title);
  h.id = id;
  const s = el('section', 'menu-section', h, ...inside);
  s.setAttribute('aria-labelledby', id);
  return s;
}

const list = (tag: 'ol' | 'ul', className: string, lines: string[]) => el(tag, className, ...lines.map((l) => el('li', '', l)));

/** Turns the page into the hunt's. */
export function dressForHunt(): void {
  const at = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  document.documentElement.classList.add('is-hunt');
  document.title = `${text.name} | Över Göteborg`;

  // The picture opens the page, with the name, who you are and the way in on top of it.
  const shot = at<HTMLImageElement>('.menu-shot');
  shot.alt = text.alt;
  shot.loading = 'eager';
  shot.src = shot.src.replace(/og\.jpg$/, 'jakt.jpg');
  const name = at('.menu-sign h1');
  name.textContent = text.name;
  const lead = at('.menu-lead');
  lead.textContent = text.lead;
  at('#start').textContent = text.start;
  const words = el('div', 'hunt-words', el('p', 'hunt-place', text.place), name, lead, at('.menu-actions'), at('#status'), el('p', 'hunt-warning', text.warning));
  at('.menu-inner').before(el('header', 'hunt-hero', shot, words));
  for (const part of ['.menu-roundel', '.menu-pole', '.menu-ground', '.menu-sign', '#departures']) at(part).remove();

  // What to do is three lines; the keys and the advice wait until they are asked for.
  const controls = at('.menu-controls');
  const more = el('details', 'hunt-more', el('summary', '', text.more));
  controls.before(section('todo-heading', text.todo, list('ol', 'hunt-steps', text.steps)), more);
  more.append(controls, section('tips-heading', text.tips, list('ul', 'hunt-tips', text.advice)));

  at('.touch-instructions').textContent = text.touch;
  at('.desktop-controls').replaceChildren(...text.keys.map(([key, does]) => {
    const keys = key === 'WASD' ? [...key] : [key];
    return el('div', '', key ? el('dt', '', ...keys.map((k) => el('kbd', '', k))) : el('dt', '', text.mouse), el('dd', '', does));
  }));

  const heading = at('#about-heading');
  heading.textContent = text.about;
  at('.menu-about').replaceChildren(heading, el('p', '', text.story));
  // No timetable here: that line and the dot before it go.
  const note = at('.menu-note');
  note.lastElementChild!.remove();
  note.lastElementChild!.remove();
}
