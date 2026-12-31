/** One die thrown for a Hack or Political Influence, as shown to the player. */
export interface CyberRoll {
  /** Tells two equal rolls apart. */
  readonly id: number;
  readonly playerId: string;
  /** Who does what to whom, e.g. "China hacks SEATO". */
  readonly title: string;
  readonly roll: number;
  /** The rolls that succeed, e.g. "1–3". */
  readonly needed: string | null;
  readonly succeeded: boolean;
  /** What came of it, e.g. "Stole 4 money." */
  readonly outcome: string;
}
