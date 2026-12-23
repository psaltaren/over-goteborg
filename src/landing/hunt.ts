// The start page of `?jakt`, "Sista leveransen": the ordinary page's own sign, board and sections, after dark, with
// what to do, how to stay alive and the hunt's keys. Its own chunk, so the ordinary page does not carry it.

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

  at('.menu-sign h1').textContent = text.name;
  at('.menu-sign').after(el('p', 'hunt-place', text.place));
  const board = at('#departures');
  board.lang = document.documentElement.lang;
  board.replaceChildren(...text.board.flatMap((cells, i) => {
    const row = el('span', 'menu-board-row', ...cells.flatMap((c, k) => (k ? [' ', el('span', '', c)] : [el('span', '', c)])));
    return i ? [' ', row] : [row];
  }));
  board.classList.remove('is-pending');

  const lead = at('.menu-lead');
  lead.textContent = text.lead;
  lead.before(el('p', 'hunt-text', el('b', '', text.from), el('span', '', text.message)));
  at('#start').textContent = text.start;
  at('#status').before(el('p', 'hunt-warning', text.warning));

  const shot = at<HTMLImageElement>('.menu-shot');
  shot.alt = text.alt;
  shot.src = shot.src.replace(/og\.jpg$/, 'jakt.jpg');
  shot.after(section('todo-heading', text.todo, list('ol', 'hunt-steps', text.steps)), section('tips-heading', text.tips, list('ul', 'hunt-tips', text.advice)));

  at('.touch-instructions').textContent = text.touch;
  at('.desktop-controls').replaceChildren(...text.keys.map(([key, does]) => {
    const keys = key === 'WASD' ? [...key] : [key];
    return el('div', '', key ? el('dt', '', ...keys.map((k) => el('kbd', '', k))) : el('dt', '', text.mouse), el('dd', '', does));
  }));

  const heading = at('#about-heading');
  heading.textContent = text.about;
  at('.menu-about').replaceChildren(heading, el('p', '', text.story));
}
