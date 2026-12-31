/** One transport's part in an attack: collect passengers, sail, land them on the target. */
export interface AiSealift {
  readonly transportId: string;
  readonly pickupZoneId: string;
  readonly dropZoneId: string;
  /** Units still on land that board at `pickupZoneId`. */
  readonly boardingUnitIds: readonly string[];
  /** Everyone who lands, including units already on board. */
  readonly landingUnitIds: readonly string[];
}

export interface AiAttackPlan {
  readonly targetId: string;
  /** Units that march, fly or sail into the target by themselves. */
  readonly unitIds: readonly string[];
  readonly sealifts: readonly AiSealift[];
  /** Launchers whose missiles soften the target up first. */
  readonly strikeLauncherIds: readonly string[];
  readonly winChance: number;
  readonly score: number;
}

/** One missile strike without a ground attack of its own. */
export interface AiStrikePlan {
  readonly launcherId: string;
  readonly targetId: string;
  readonly gain: number;
}

export interface AiPurchasePlan {
  readonly publicSpending: number;
  /** One entry per unit, in the order they should be bought. */
  readonly unitIds: readonly string[];
}

export type AiCyberPlan =
  | { readonly action: 'hack'; readonly targetPlayerId: string }
  | { readonly action: 'upgradeHackLevel' }
  | { readonly action: 'influence'; readonly targetRegionId: string }
  | { readonly action: 'sabotage'; readonly targetPlayerId: string; readonly targetRegionId: string };

export interface AiTacticalMove {
  readonly unitId: string;
  readonly regionId: string;
}

export interface AiPlacement {
  readonly unitId: string;
  readonly destinationId: string;
}

/** What one transport does during Tactical Moves, in this order; every step is optional. */
export interface AiTransportOrder {
  readonly transportId: string;
  readonly landings: readonly AiTacticalMove[];
  readonly pickupZoneId: string | null;
  readonly boardingUnitIds: readonly string[];
  readonly sailToZoneId: string | null;
}
