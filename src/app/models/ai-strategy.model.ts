import { AiDifficulty, AiDoctrine } from './ai-config.model';

/** What owning a region is worth to the AI, expressed in money so it can be weighed directly against unit costs. */
export interface AiRegionWorthTuning {
  /** How many turns of the region's income count towards its worth. */
  readonly incomeHorizonTurns: number;
  readonly factory: number;
  readonly star: number;
  /** Multiplies `star` once the AI's faction or team is within `starEndgameMargin` stars of winning. */
  readonly starEndgameMultiplier: number;
  readonly starEndgameMargin: number;
  readonly ownCapital: number;
  readonly enemyCapital: number;
}

export interface AiAttackTuning {
  readonly attacksPerTurn: number;
  /** Added once the Threat Track reaches Total War. */
  readonly totalWarExtraAttacks: number;
  /** The AI stops adding units to an attack once it is this likely to win. */
  readonly comfortableWinChance: number;
  /** Lower bar used when retaking its own capital or fighting on its own soil. */
  readonly recoveryMinimumWinChance: number;
  readonly minimumScore: number;
  readonly ownLossWeight: number;
  readonly enemyLossWeight: number;
  /** How much the Citizen Satisfaction cost of a neutral capture grows with each further one in the same turn. */
  readonly repeatCapturePenaltyGrowth: number;
  /** Lowers the worth of attacking a neutral region the AI is already winning over peacefully. */
  readonly claimedNeutralWorthFactor: number;
}

export interface AiDefenceTuning {
  /** Share of everything an enemy could send at a region that the AI expects to actually face there. */
  readonly threatFocusShare: number;
  readonly capitalMinimumHold: number;
  readonly capitalMinimumGarrison: number;
}

export interface AiPositioningTuning {
  readonly attackReadinessWeight: number;
  /** Attack-to-defence power ratio at which a target counts as fully prepared for. */
  readonly comfortablePowerRatio: number;
  readonly frontDistancePenalty: number;
  readonly unreachableFrontDistance: number;
  /** Gain for waiting next to a friendly transport with room on board. */
  readonly stagingGain: number;
  readonly minimumMoveGain: number;
  /** A unit contributing less than this where it stands is free to be shipped elsewhere. */
  readonly idleGain: number;
}

export interface AiPurchaseTuning {
  readonly landAndAirUnitIds: readonly string[];
  readonly maximumShareByUnitId: Readonly<Record<string, number>>;
  readonly transportUnitId: string;
  readonly maximumTransports: number;
  readonly transportGainPerStrandedUnit: number;
  /** Cheapest first; the first one likely to beat the threatening fleet is preferred. */
  readonly warshipUnitIds: readonly string[];
  readonly warshipGainPerThreatenedShipCost: number;
  readonly minimumGainPerCost: number;
  /** Money above this left after buying goes into Citizen Satisfaction instead of piling up. */
  readonly savingsLimit: number;
}

export interface AiMissileTuning {
  /** Gain a missile must add to an attack to be worth firing now instead of keeping it. */
  readonly useCost: number;
  /** Smallest gain that justifies a strike on its own, without a ground attack. */
  readonly minimumStrikeGain: number;
  /** Weighs the gain of buying a missile against the gain of buying units. */
  readonly purchaseWeight: number;
  /** Missiles the AI keeps in Reserve at most. */
  readonly maximumMissiles: number;
  /** The AI stops adding Rocket Systems once it has this many launchers, warships included. */
  readonly maximumLaunchers: number;
  /** Gain of one more launcher while below `maximumLaunchers`. */
  readonly launcherGain: number;
  /** How strongly launchers are drawn towards the front, per region of distance. */
  readonly launcherFrontPull: number;
}

export interface AiPublicSpendingTuning {
  /** Satisfaction kept in hand to absorb the penalty of this turn's neutral captures. */
  readonly captureReserve: number;
  readonly maximumTreasuryShare: number;
  readonly surplusTarget: number;
}

export interface AiCyberTuning {
  readonly remoteInfluenceFactor: number;
  readonly garrisonWorthFactor: number;
  readonly rivalBlockFactor: number;
  readonly stolenMoneyDenialFactor: number;
  /** For how many turns of hacking a higher Hack Level is expected to pay back. */
  readonly hackUpgradeHorizonTurns: number;
  readonly sabotageFactoryWorth: number;
  readonly sabotageThreatWeight: number;
}

/** How a doctrine shifts the shared rules: the same decisions, weighed differently. */
export interface AiDoctrineTuning {
  readonly minimumWinChance: number;
  readonly extraAttacks: number;
  readonly offenceWeight: number;
  readonly defenceWeight: number;
  readonly cyberWeight: number;
}

/** Every number behind Solo Command Mode's decision making (data/ai-strategy.json). */
export interface AiStrategyData {
  readonly regionWorth: AiRegionWorthTuning;
  readonly attack: AiAttackTuning;
  readonly defence: AiDefenceTuning;
  readonly positioning: AiPositioningTuning;
  readonly purchase: AiPurchaseTuning;
  readonly missile: AiMissileTuning;
  readonly publicSpending: AiPublicSpendingTuning;
  readonly cyber: AiCyberTuning;
  readonly doctrines: Readonly<Record<AiDoctrine, AiDoctrineTuning>>;
  /** Largest relative error (0..1) in the AI's own estimates, per difficulty. */
  readonly misjudgementByDifficulty: Readonly<Record<AiDifficulty, number>>;
}
