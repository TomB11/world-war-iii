import { DICE_SIDES } from '../../engine/constants/dice.constants';

/** The rolls that succeed when a die must show `highest` or less, e.g. "1–3". */
export function winningRolls(highest: number): string {
  const top = Math.min(highest, DICE_SIDES);
  return top > 1 ? `1–${top}` : `${top}`;
}

/** Chance of such a roll, in whole percent. */
export function winChancePercent(highest: number): number {
  return Math.round((Math.min(highest, DICE_SIDES) / DICE_SIDES) * 100);
}
