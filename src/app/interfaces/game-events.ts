import { GamePhase } from '../models/game-state.model';
import { AttackRecordKind } from '../models/attack-record.model';
import { ThreatThreshold } from '../models/ai-threat-track.model';
import { AiSabotageEffect } from '../models/ai-sabotage.model';
import { MissileOutcome, MissileResult } from '../models/region-combat.model';

/**
 * Events emitted by the Game Engine. The UI subscribes to these but never
 * causes state changes directly (see CODING_STANDARDS.md section 7).
 * Additional event types are appended here as later phases add commands.
 */

export interface RegionSelectedEvent {
  readonly type: 'RegionSelected';
  readonly regionId: string;
}

export interface RegionDeselectedEvent {
  readonly type: 'RegionDeselected';
}

export interface IncomeCollectedEvent {
  readonly type: 'IncomeCollected';
  readonly playerId: string;
  readonly amount: number;
}

export interface UnitPurchasedEvent {
  readonly type: 'UnitPurchased';
  readonly playerId: string;
  readonly unitId: string;
  readonly quantity: number;
}

export interface PurchaseRejectedEvent {
  readonly type: 'PurchaseRejected';
  readonly playerId: string;
  readonly reason: string;
}

export interface PhaseAdvancedEvent {
  readonly type: 'PhaseAdvanced';
  readonly phase: GamePhase;
}

export interface TurnEndedEvent {
  readonly type: 'TurnEnded';
  readonly previousPlayerId: string;
  readonly nextPlayerId: string;
  readonly turnNumber: number;
}

export interface UnitDeployedEvent {
  readonly type: 'UnitDeployed';
  readonly playerId: string;
  readonly unitInstanceId: string;
  readonly unitId: string;
  readonly regionId: string;
}

export interface UnitMovedEvent {
  readonly type: 'UnitMoved';
  readonly unitInstanceId: string;
  readonly fromRegionId: string;
  readonly toRegionId: string;
}

/** An Attack Moves Phase attack was undone before the phase ended; the unit is back at `fromRegionId`. */
export interface AttackCancelledEvent {
  readonly type: 'AttackCancelled';
  readonly playerId: string;
  readonly unitInstanceId: string;
  readonly kind: AttackRecordKind;
  readonly fromRegionId: string;
  readonly toRegionId: string;
}

/** A Tactical Moves Phase move was undone before the phase ended. */
export interface MoveCancelledEvent {
  readonly type: 'MoveCancelled';
  readonly playerId: string;
  readonly unitInstanceId: string;
  readonly fromRegionId: string;
  readonly toRegionId: string;
}

export interface UnitLoadedEvent {
  readonly type: 'UnitLoaded';
  readonly unitInstanceId: string;
  readonly transportInstanceId: string;
}

export interface UnitUnloadedEvent {
  readonly type: 'UnitUnloaded';
  readonly unitInstanceId: string;
}

export interface MovementRejectedEvent {
  readonly type: 'MovementRejected';
  readonly playerId: string;
  readonly reason: string;
}

export interface RegionCapturedEvent {
  readonly type: 'RegionCaptured';
  /** Who took it; the region itself may have gone back to a teammate (engine/commands/shared/capture-owner.ts). */
  readonly playerId: string;
  readonly regionId: string;
  readonly previousOwnerId: string | null;
}

/** A unit moved into a defended region (the combat move) — both armies now co-locate, awaiting combat resolution (PROJECT_RULES.md sections 7/8). */
export interface RegionContestedEvent {
  readonly type: 'RegionContested';
  readonly playerId: string;
  readonly regionId: string;
}

/** A Rocket System declared a supporting missile strike on a region its own side is already attacking (PROJECT_RULES.md section 15) — the launcher stays put. */
export interface MissileStrikeDeclaredEvent {
  readonly type: 'MissileStrikeDeclared';
  readonly playerId: string;
  readonly regionId: string;
  readonly unitInstanceId: string;
}

export interface CitizenSatisfactionChangedEvent {
  readonly type: 'CitizenSatisfactionChanged';
  readonly playerId: string;
  readonly citizenSatisfaction: number;
  readonly rebellionLevel: number;
}

export interface RebelArmySpawnedEvent {
  readonly type: 'RebelArmySpawned';
  readonly playerId: string;
  readonly regionId: string;
}

export interface PublicSpendingRejectedEvent {
  readonly type: 'PublicSpendingRejected';
  readonly playerId: string;
  readonly reason: string;
}

export interface CyberAttackRejectedEvent {
  readonly type: 'CyberAttackRejected';
  readonly playerId: string;
  readonly reason: string;
}

export interface HackResolvedEvent {
  readonly type: 'HackResolved';
  readonly playerId: string;
  readonly targetPlayerId: string;
  readonly attackRoll: number;
  readonly succeeded: boolean;
  readonly moneyStolen: number;
}

export interface PoliticalInfluenceResolvedEvent {
  readonly type: 'PoliticalInfluenceResolved';
  readonly playerId: string;
  readonly regionId: string;
  readonly roll: number;
  readonly succeeded: boolean;
  readonly capturedRegion: boolean;
}

export interface HackLevelUpgradedEvent {
  readonly type: 'HackLevelUpgraded';
  readonly playerId: string;
  readonly hackLevel: number;
}

export interface CombatRejectedEvent {
  readonly type: 'CombatRejected';
  readonly playerId: string;
  readonly reason: string;
}

export interface CombatRoundRolledEvent {
  readonly type: 'CombatRoundRolled';
  readonly regionId: string;
}

/** A previously-declared missile strike was fired (FireMissileCommand) — carries the launcher's region alongside the battle's, purely so the map can animate a projectile traveling between them (CombatRoundRolled alone doesn't distinguish "this round was a missile" from an ordinary die roll). */
export interface MissileFiredEvent {
  readonly type: 'MissileFired';
  readonly regionId: string;
  readonly launcherRegionId: string;
}

export interface CasualtyRemovedEvent {
  readonly type: 'CasualtyRemoved';
  readonly regionId: string;
  readonly unitInstanceId: string;
}

export interface PhaseAdvanceRejectedEvent {
  readonly type: 'PhaseAdvanceRejected';
  readonly playerId: string;
  readonly reason: string;
}

/** A region's Attack Phase battle finished — either the defenders were wiped (region captured by force) or the attackers were wiped (attack repelled). */
export interface RegionCombatResolvedEvent {
  readonly type: 'RegionCombatResolved';
  readonly regionId: string;
  readonly attackerId: string;
  readonly captured: boolean;
  readonly attackerWon: boolean;
  /** Only for a missile strike that stood alone: how it ended (PROJECT_RULES.md section 15). */
  readonly standaloneStrikeOutcome?: MissileOutcome;
  /** Dice of the last missile of such a strike — its RegionCombat is already gone, so the battle report has no other source. */
  readonly missileResult?: MissileResult;
}

export interface MissileStrikeResolvedEvent {
  readonly type: 'MissileStrikeResolved';
  readonly regionId: string;
  readonly missileId: string;
  readonly attackRoll: number | null;
  readonly outcome: MissileOutcome;
}

/** Solo Command Mode: the shared AI Threat Track increased by 1 (see engine/commands/increment-threat.command.ts). */
export interface ThreatIncreasedEvent {
  readonly type: 'ThreatIncreased';
  readonly playerId: string;
  readonly newLevel: number;
  readonly crossedThreshold: ThreatThreshold | null;
}

/** Solo Command Mode: a one-time bonus (or difficulty preset) credited treasury with no cost (see engine/commands/grant-free-treasury.command.ts). */
export interface TreasuryGrantedEvent {
  readonly type: 'TreasuryGranted';
  readonly playerId: string;
  readonly amount: number;
  readonly reason: string;
}

/** Solo Command Mode: units were added to Reserve with no cost (see engine/commands/grant-free-units.command.ts). */
export interface FreeUnitsGrantedEvent {
  readonly type: 'FreeUnitsGranted';
  readonly playerId: string;
  readonly unitId: string;
  readonly quantity: number;
}

/** Solo Command Mode: a Threat Track / Nightmare-difficulty bonus hack resolved outside the normal Cyber Attack cost/slot (see engine/commands/ai-free-cyber-attack.command.ts). */
export interface AiFreeCyberAttackResolvedEvent {
  readonly type: 'AiFreeCyberAttackResolved';
  readonly playerId: string;
  readonly targetPlayerId: string;
  readonly attackRoll: number;
  readonly succeeded: boolean;
  readonly moneyStolen: number;
}

/** Solo Command Mode: a Sabotage action resolved against the richest enemy region's owner (see engine/commands/ai-sabotage.command.ts). */
export interface AiSabotageResolvedEvent {
  readonly type: 'AiSabotageResolved';
  readonly playerId: string;
  readonly targetPlayerId: string;
  readonly targetRegionId: string;
  readonly effect: AiSabotageEffect;
}

/** Solo Command Mode: the Threat Track's free missile strike bonus resolved as a stand-alone bombardment (see engine/commands/apply-free-missile-strike.command.ts). */
export interface FreeMissileStrikeResolvedEvent {
  readonly type: 'FreeMissileStrikeResolved';
  readonly playerId: string;
  readonly targetRegionId: string;
  readonly missileId: string;
  readonly outcome: MissileOutcome;
  readonly destroyedUnitInstanceId: string | null;
}

export type GameEngineEvent =
  | RegionSelectedEvent
  | RegionDeselectedEvent
  | IncomeCollectedEvent
  | UnitPurchasedEvent
  | PurchaseRejectedEvent
  | PhaseAdvancedEvent
  | TurnEndedEvent
  | UnitDeployedEvent
  | UnitMovedEvent
  | AttackCancelledEvent
  | MoveCancelledEvent
  | UnitLoadedEvent
  | UnitUnloadedEvent
  | MovementRejectedEvent
  | RegionCapturedEvent
  | RegionContestedEvent
  | MissileStrikeDeclaredEvent
  | CitizenSatisfactionChangedEvent
  | RebelArmySpawnedEvent
  | PublicSpendingRejectedEvent
  | CyberAttackRejectedEvent
  | HackResolvedEvent
  | PoliticalInfluenceResolvedEvent
  | HackLevelUpgradedEvent
  | CombatRejectedEvent
  | CombatRoundRolledEvent
  | MissileFiredEvent
  | CasualtyRemovedEvent
  | PhaseAdvanceRejectedEvent
  | RegionCombatResolvedEvent
  | MissileStrikeResolvedEvent
  | ThreatIncreasedEvent
  | TreasuryGrantedEvent
  | FreeUnitsGrantedEvent
  | AiFreeCyberAttackResolvedEvent
  | AiSabotageResolvedEvent
  | FreeMissileStrikeResolvedEvent;
