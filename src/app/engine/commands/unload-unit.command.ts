import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { GameEngineEvent } from '../../interfaces/game-events';
import { UnitDefinition } from '../../models/unit.model';
import { AttackRecord } from '../../models/attack-record.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { EconomyConfig } from '../../models/economy-config.model';
import { Faction } from '../../models/faction.model';
import { RulesEngine } from '../rules-engine';
import { ownerAfterCapture } from './shared/capture-owner';
import { applyForceCaptureSatisfactionPenalty, citizenSatisfactionDelta } from './shared/capture-penalties';

/**
 * Disembarks a unit from its transport (PROJECT_RULES.md section 30). A
 * land/support unit lands on a coast bordering the transport's sea zone for
 * one movement point; an aircraft takes off and may fly as far as its
 * remaining movement allows, paying the distance flown. Phase-dependent:
 * - Tactical Moves: a peaceful landing onto a friendly or empty coast, logged
 *   in GameState.tacticalMoveRecords, so CancelMoveCommand can undo it.
 * - Attack Moves: an amphibious ASSAULT onto a hostile coast (section 7) —
 *   undefended coast is captured (stamped with capturedOnTurn, same
 *   held-a-full-round-before-producing rule as any other capture, section
 *   18), defended coast becomes contested (both armies co-locate), exactly
 *   like a land attack (section 8). A unit that can't capture alone
 *   (Helicopter) can't take an undefended coast by itself. An aircraft with
 *   canAttackShips may instead strike a sea zone holding hostile ships. The assault is
 *   logged in GameState.attackRecords, so CancelAttackCommand can undo it. The valid landing
 *   set for each phase comes from RulesEngine.getReachableUnloads.
 */
export class UnloadUnitCommand implements Command {
  readonly type = 'UnloadUnit';

  constructor(
    private readonly playerId: string,
    private readonly unitInstanceId: string,
    private readonly destinationRegionId: string,
    private readonly unitCatalog: Readonly<Record<string, UnitDefinition>>,
    private readonly economyConfig: EconomyConfig,
    private readonly factions: Readonly<Record<string, Faction>>,
    private readonly rules: RulesEngine = new RulesEngine(),
  ) {}

  execute(state: GameState): CommandResult {
    const reject = (reason: string): CommandResult => ({
      state,
      events: [{ type: 'MovementRejected', playerId: this.playerId, reason }],
    });

    if (state.phase !== 'attackMoves' && state.phase !== 'tacticalMoves') {
      return reject('Unloading is only allowed during the Attack Moves or Tactical Moves phase');
    }

    if (state.activePlayerId !== this.playerId) {
      return reject('It is not your turn');
    }

    const unit = this.rules.getUnitInstance(state, this.unitInstanceId);
    if (!unit || unit.ownerId !== this.playerId) {
      return reject(`Unknown unit "${this.unitInstanceId}"`);
    }

    if (unit.transportedBy === null) {
      return reject('Unit is not embarked');
    }

    if (unit.movesRemaining <= 0) {
      return reject('This unit has no movement remaining to disembark this turn');
    }

    const cost = this.rules
      .getReachableUnloads(state, unit, this.unitCatalog, this.factions)
      .get(this.destinationRegionId);
    if (cost === undefined) {
      return reject('This unit has no valid landing here');
    }

    const defenders = state.units.filter(
      (candidate) =>
        candidate.regionId === this.destinationRegionId &&
        this.rules.isHostileTo(state, candidate.ownerId, this.playerId, this.factions),
    );
    const isAmphibiousAssault = state.phase === 'attackMoves';

    // The disembarking unit always leaves the transport, lands in the target
    // region, pays the movement cost, and (on an assault) is marked as
    // having fought this turn.
    const disembark = (candidate: UnitInstance): UnitInstance =>
      candidate.id === this.unitInstanceId
        ? {
            ...candidate,
            transportedBy: null,
            regionId: this.destinationRegionId,
            movesRemaining: candidate.movesRemaining - cost,
            hasFoughtThisTurn: isAmphibiousAssault ? true : candidate.hasFoughtThisTurn,
          }
        : candidate;

    const targetRegion = state.regions[this.destinationRegionId];
    const strikesShips = isAmphibiousAssault && defenders.length > 0 && this.destinationRegionId in state.seaZones;
    if (!targetRegion && !strikesShips) {
      return reject(`Unknown region "${this.destinationRegionId}"`);
    }

    // PEACEFUL landing (Tactical Moves): friendly/empty coast, no combat.
    if (!isAmphibiousAssault) {
      return {
        state: {
          ...state,
          units: state.units.map(disembark),
          tacticalMoveRecords: [
            ...(state.tacticalMoveRecords ?? []),
            {
              unitInstanceId: this.unitInstanceId,
              fromRegionId: unit.regionId,
              toRegionId: this.destinationRegionId,
              movesBefore: unit.movesRemaining,
              leftTransportId: unit.transportedBy,
            },
          ],
        },
        events: [{ type: 'UnitUnloaded', unitInstanceId: this.unitInstanceId }],
      };
    }

    const unitDef = this.unitCatalog[unit.unitId];
    const assaultRecord: AttackRecord = {
      kind: 'contest',
      unitInstanceId: this.unitInstanceId,
      fromRegionId: unit.regionId,
      toRegionId: this.destinationRegionId,
      movesBefore: unit.movesRemaining,
      hadFoughtBefore: unit.hasFoughtThisTurn,
      launchedFromTransportId: unit.transportedBy,
    };

    // AMPHIBIOUS ASSAULT onto a DEFENDED coast, or an aircraft striking ships at sea: contest (co-locate).
    if (defenders.length > 0) {
      return {
        state: {
          ...state,
          units: state.units.map(disembark),
          attackRecords: [...state.attackRecords, assaultRecord],
        },
        events: [
          { type: 'UnitUnloaded', unitInstanceId: this.unitInstanceId },
          { type: 'RegionContested', playerId: this.playerId, regionId: this.destinationRegionId },
        ],
      };
    }

    // AMPHIBIOUS ASSAULT onto an UNDEFENDED coast: this unit must be able to
    // take ground on its own (Helicopters can't, section 22).
    if (!targetRegion) {
      return reject(`Unknown region "${this.destinationRegionId}"`);
    }
    if (unitDef?.canCapture === false) {
      return reject(`${unitDef.name} units cannot capture a region on their own`);
    }

    // UNDEFENDED capture: flip ownership + by-force Citizen penalties (section 5).
    const previousOwnerId = targetRegion.ownerId;
    const nextPlayers = applyForceCaptureSatisfactionPenalty(
      state.players,
      this.playerId,
      previousOwnerId,
      this.economyConfig,
    );

    const events: readonly GameEngineEvent[] = [
      { type: 'UnitUnloaded', unitInstanceId: this.unitInstanceId },
      { type: 'RegionCaptured', playerId: this.playerId, regionId: this.destinationRegionId, previousOwnerId },
    ];
    return {
      state: {
        ...state,
        regions: {
          ...state.regions,
          [this.destinationRegionId]: {
            ...targetRegion,
            ownerId: ownerAfterCapture(state, targetRegion, this.playerId, this.factions, this.rules),
            capturedOnTurn: state.turnNumber,
          },
        },
        units: state.units.map(disembark),
        players: nextPlayers,
        attackRecords: [
          ...state.attackRecords,
          {
            ...assaultRecord,
            kind: 'capture',
            previousOwnerId,
            previousCapturedOnTurn: targetRegion.capturedOnTurn,
            satisfactionDelta: citizenSatisfactionDelta(state.players, nextPlayers),
          },
        ],
      },
      events,
    };
  }
}
