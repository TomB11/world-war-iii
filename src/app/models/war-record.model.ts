export interface BattleRecord {
  readonly locationId: string;
  readonly turnNumber: number;
  readonly attackerId: string;
  /** A player, or a synthetic owner id for neutral units and rebels. */
  readonly defenderId: string;
  /** Units that took part, and how many of them were lost. */
  readonly attackers: number;
  readonly defenders: number;
  readonly attackerLosses: number;
  readonly defenderLosses: number;
  readonly attackerWon: boolean;
}

/** What the war has cost and changed so far, for the closing summary; no rule depends on it. */
export interface WarRecord {
  /** Regions each owner has taken, by force or by influence. */
  readonly regionsTaken: Readonly<Record<string, number>>;
  /** Units each owner has lost in battle, cargo of sunk ships included. */
  readonly unitsLost: Readonly<Record<string, number>>;
  /** The finished battle with the most units in it. */
  readonly largestBattle: BattleRecord | null;
}
