/** A position on the battlefield canvas, in CSS pixels from its top-left corner. */
export interface BattlePoint {
  readonly x: number;
  readonly y: number;
}

/** What a unit's weapon looks like when it fires on the combat board (cosmetic only). */
export type BattleWeapon = 'rifle' | 'shell' | 'rocket' | 'torpedo' | 'missile';

/** One shot drawn across the battlefield. The dice already decided the outcome; this only shows it. */
export interface BattleShot {
  readonly weapon: BattleWeapon;
  readonly from: BattlePoint;
  readonly to: BattlePoint;
  readonly hit: boolean;
  readonly delayMs: number;
  /** The shot is destroyed on its way, by an interceptor fired from this point. */
  readonly interceptedFrom?: BattlePoint;
}
