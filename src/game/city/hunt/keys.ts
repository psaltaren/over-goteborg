// Which keys do anything right now, for the list one can have on the picture: walking, on the scooter, in a car, or held
// by someone. Only what works at the moment, so that it stays short. Pure.

export interface Now { on: 'foot' | 'scooter' | 'car'; held: boolean; armed: boolean; phones: boolean; touch: boolean }
export type Word = 'walk' | 'drive' | 'run' | 'boost' | 'strike' | 'tear' | 'guard' | 'sneak' | 'aim' | 'reload' | 'throwIt' | 'vehicle' | 'off' | 'jump' | 'aimFirst' | 'onOff';
/** A key: one the player may have chosen anew, one that is always the same, or the mouse. */
export type Key = 'walk' | 'run' | 'jump' | 'use' | 'punch' | 'left' | 'right' | 'C' | 'F' | 'R' | 'T';

/** What does what. On a phone the buttons say it themselves: only what they do not say. */
export function working(now: Now): Array<[Key[], Word]> {
  if (now.held) return [[['left', 'punch'], 'tear']];
  if (now.on !== 'foot') return now.touch ? (now.on === 'scooter' ? [[['run'], 'onOff']] : [[['walk'], 'drive']]) : [[['walk'], 'drive'], ...(now.on === 'scooter' ? [[['run'], 'boost'] as [Key[], Word]] : []), [['use'], 'off']];
  if (now.touch) return [[['punch'], 'strike'], [['C'], 'onOff'], ...(now.armed ? [[['right'], 'aimFirst'] as [Key[], Word]] : [])];
  return [
    [['walk'], 'walk'], [['run'], 'run'], [['jump'], 'jump'], [['C'], 'sneak'], [['left', 'punch'], 'strike'], [['F'], 'guard'],
    ...(now.armed ? [[['right'], 'aim'], [['R'], 'reload']] as Array<[Key[], Word]> : []),
    ...(now.phones ? [[['T'], 'throwIt'] as [Key[], Word]] : []),
    [['use'], 'vehicle'],
  ];
}
