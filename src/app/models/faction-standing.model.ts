/** How one faction placed when the war ended (PROJECT_RULES.txt section 2). */
export interface FactionStanding {
  readonly playerId: string;
  readonly starRegions: number;
  readonly otherRegions: number;
  readonly treasury: number;
  /** Every region held, with or without a star, plus the treasury. */
  readonly score: number;
  /** Place among all factions; equal scores share a place. */
  readonly overallRank: number;
  readonly allianceRank: number;
}
