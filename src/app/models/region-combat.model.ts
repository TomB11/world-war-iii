/**
 * Tracks an in-progress dice battle for one contested region, resolved
 * during the Attack Phase (PROJECT_RULES.md sections 9-14). Created lazily
 * on the first roll and removed once the fight ends (region captured or
 * attack repelled) — a region absent from GameState.combats simply hasn't
 * had its first die rolled yet.
 *
 * If the attacker declared a missile strike (a Rocket System present —
 * PROJECT_RULES.md section 15), the battle opens with a missile sub-phase
 * before any of that — missiles always resolve first. The sub-phase is two
 * clicks, mirroring the normal attacker/defender roll flow: 'missileChoice'
 * (pick which missile from Reserve — SelectMissileCommand arms it and moves
 * to 'missileRoll') then 'missileRoll' (the armed missile sits visibly in
 * its hit-threshold column same as any other attacking unit; the player
 * clicks Roll themselves — FireMissileCommand — to resolve interception and
 * the hit roll, optionally landing on 'missileCasualty'). It repeats once for
 * every launcher that struck this region.
 *
 * Each round is a simultaneous exchange (PROJECT_RULES.md section 10):
 * attacker rolls, then defender rolls (with its full pre-casualty roster —
 * a unit due to die this round still gets its own roll first), and only
 * then are both sides' casualties assigned and removed.
 */
export type CombatStep =
  | 'missileChoice'
  | 'missileRoll'
  | 'missileCasualty'
  | 'submarineSurpriseRoll'
  | 'submarineSurpriseCasualty'
  | 'attackerRoll'
  | 'defenderRoll'
  | 'defenderCasualty'
  | 'attackerCasualty';

/** A unit removed as a casualty this battle — kept around (instead of just vanishing) so the combat board can still show it in its column's casualty slot. */
export interface CombatCasualty {
  readonly instanceId: string;
  readonly unitId: string;
}

/** One unit's die roll this round, kept per-unit so the combat board can show exactly which unit rolled what (and whether it hit) next to its own icon. */
export interface CombatDieRoll {
  readonly instanceId: string;
  readonly unitId: string;
  readonly roll: number;
  readonly hit: boolean;
}

export type MissileOutcome = 'intercepted' | 'hit' | 'miss';

/** The outcome of the last fired missile, kept for display until the next one is armed (PROJECT_RULES.md section 15). */
export interface MissileResult {
  readonly missileId: string;
  /** Defender's interception roll — only rolled after a hit, and only if a defending Rocket System was in range; otherwise null. */
  readonly interceptRoll: number | null;
  /** Attacker's hit roll, always rolled first. */
  readonly attackRoll: number | null;
  readonly outcome: MissileOutcome;
}

export interface RegionCombat {
  readonly regionId: string;
  readonly round: number;
  readonly step: CombatStep;
  /** Hits the attacker scored this round — the defender must remove this many of their own units. */
  readonly pendingDefenderCasualties: number;
  /** Hits the defender scored this round — the attacker must remove this many of their own units. */
  readonly pendingAttackerCasualties: number;
  readonly lastAttackerRolls: readonly CombatDieRoll[];
  readonly lastDefenderRolls: readonly CombatDieRoll[];
  readonly attackerCasualties: readonly CombatCasualty[];
  readonly defenderCasualties: readonly CombatCasualty[];
  /** Set by SelectMissileCommand during 'missileRoll', cleared once FireMissileCommand resolves it. Null the rest of the time. */
  readonly armedMissileUnitId: string | null;
  /** Null until a missile is fired (or the missile phase is skipped) this battle. */
  readonly missileResult: MissileResult | null;
}
