/**
 * A UnitDefinition is a catalog entry loaded from data/units.json.
 * Attack/defense/movement are unused until Phase 5 (Movement) and Phase 6
 * (Combat) but are part of the schema now so units.json never needs a
 * breaking shape change later (PROJECT_RULES.md section 28).
 */
export type UnitCategory = 'land' | 'air' | 'naval' | 'support' | 'transport' | 'missile';

export interface UnitDefinition {
  readonly id: string;
  readonly name: string;
  /** Short rules reference shown by unit tooltips in the region detail panel. */
  readonly specialAbility?: string;
  readonly category: UnitCategory;
  readonly cost: number;
  readonly attack: number;
  readonly defense: number;
  readonly movement: number;
  /** Total carrying slots (land + air), used only for the "is this a transport" check. Per-category limits are below. */
  readonly transportCapacity: number;
  /** Land/support units this transport can carry (PROJECT_RULES.md sections 28-30). Defaults to 0. */
  readonly transportLandCapacity?: number;
  /** Air units this transport can carry / land (PROJECT_RULES.md sections 24/29). Defaults to 0. */
  readonly transportAirCapacity?: number;
  /** Exact passenger unit ids accepted by this transport. When omitted, the legacy category-based rules apply. */
  readonly transportAllowedUnitIds?: readonly string[];
  /** Category-slot cost per passenger unit. Defaults to 1, allowing heavy land units to consume more than one slot. */
  readonly transportPassengerSlotCosts?: Readonly<Record<string, number>>;
  /** Whether this transport's air slots accept Fighters, not just Helicopters (only the Aircraft Carrier — sections 26/29). Defaults to false. */
  readonly transportAcceptsFighters?: boolean;
  /** Whether this unit may only be carried by a Fighter-capable transport, i.e. an Aircraft Carrier (Fighter — section 26). Defaults to false. */
  readonly requiresCarrier?: boolean;
  /** Whether a successful undefended capture by this unit can continue into a second adjacent undefended region (PROJECT_RULES.md section 21 — Tank). Defaults to false when absent. */
  readonly captureThrough?: boolean;
  /** Whether this unit can claim a region after surviving a battle (PROJECT_RULES.md sections 22/26 — Helicopters and Fighters cannot hold ground alone). Defaults to true when absent. */
  readonly canCapture?: boolean;
  /** Whether this air unit can attack hostile ships in a sea zone (PROJECT_RULES.md sections 22/26 — Helicopter and Fighter). It flies back after winning (engine/commands/shared/aircraft-return.ts). Defaults to false when absent. */
  readonly canAttackShips?: boolean;
  /** Whether moving this unit into a defended enemy region can declare a missile strike (PROJECT_RULES.md section 15 — Rocket System and Destroyer). Defaults to false when absent. */
  readonly canDeclareMissile?: boolean;
  /** For a missile (category 'missile') only: how many hops away a Rocket System holding one in Reserve may declare a strike (PROJECT_RULES.md section 16 — Missile B's longer range). Defaults to 1 when absent. */
  readonly missileRange?: number;
  /** Enemy naval unit ids that block this vessel from submerging through their sea zone. */
  readonly navalBypassBlockedUnitIds?: readonly string[];
  /** Whether an attack opened by this unit receives a submarine surprise-first roll. */
  readonly submarineSurpriseAttack?: boolean;
}

/** One line of a player's Reserve: how many of a given unit type are awaiting deployment. */
export interface ReserveEntry {
  readonly unitId: string;
  readonly quantity: number;
}
