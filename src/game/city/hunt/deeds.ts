// What was done with the parcel at Domkyrkan's door, and all that comes of it: who walks beside one, how well the dead
// find one, whose telephone rings, and which of the six ends the night comes to. Pure.

/** Left at the door, opened, or taken along with Mira to be thrown away. */
export type Deed = 'left' | 'opened' | 'thrown';
export const DEEDS: readonly Deed[] = ['left', 'opened', 'thrown'];
/** The deed; and whether one went up to Mira earlier that evening and listened. */
export interface Tale { deed: Deed; heard: boolean }
/** Mira is elsewhere; beside one; or called by the switchboard, and does not hear anything else. */
export type Beside = 'gone' | 'here' | 'called';

/** The parcel was delivered, as far as the switchboard knows: they look less hard. Its telephone brings more of them. */
export const DULL = 0.6, DRAWN = 1.15;
/** Seconds until the telephone out of the parcel lies in the pocket again. */
export const BACK = 16;

export const atFirst = (t: Tale): Beside => (t.deed === 'thrown' ? 'here' : 'gone');
/** When the last wave comes: who was listened to comes, or stays; who was not is called. */
export const atLast = (t: Tale, now: Beside): Beside => (t.heard ? 'here' : now === 'gone' ? 'gone' : 'called');

/** Which end: three for whoever answers, three for whoever walks out while it rings. */
export const endOf = (t: Tale, mira: boolean, answered: boolean): number => (answered ? 0 : 3) + (mira ? 2 : t.deed === 'opened' ? 1 : 0);
export const ENDS = 6;

/** As it is kept between two evenings, after the number of the place. */
export const kept = (t: Tale): string => ({ left: 'l', opened: 'o', thrown: 'm' })[t.deed] + (t.heard ? 'h' : '');
export const told = (s: string): Tale => ({ deed: s.includes('m') ? 'thrown' : s.includes('o') ? 'opened' : 'left', heard: s.includes('h') });

/** The ends seen so far, with this one. */
export const seen = (was: unknown, end: number): number[] => [...new Set([...(Array.isArray(was) ? was : []), end])].filter((n): n is number => Number.isInteger(n) && n >= 0 && n < ENDS).sort();
