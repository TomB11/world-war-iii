import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { GameEngineEvent } from '../../interfaces/game-events';
import { EconomyConfig } from '../../models/economy-config.model';
import { UnitDefinition } from '../../models/unit.model';
import { Faction } from '../../models/faction.model';
import { CombatCasualty, CombatStep, RegionCombat } from '../../models/region-combat.model';
import { DEFENDER_CASUALTY_STEPS } from '../constants/casualty-steps.constants';
import { RulesEngine } from '../rules-engine';
import { ownerAfterCapture } from './shared/capture-owner';
import { applyForceCaptureSatisfactionPenalty } from './shared/capture-penalties';
import { returnAircraftFromSea } from './shared/aircraft-return';
import { endStandaloneStrike } from './shared/standalone-strike';
import { REBEL_OWNER_ID } from '../../core/constants/synthetic-owner-ids.constants';

/**
 * Removes one unit as a casualty during a region's Attack Phase battle
 * (PROJECT_RULES.md sections 10/13-15, retreat excluded — combat always
 * fights to a wipeout). The player picks which of the losing side's units
 * dies. Handles three cases the same way (always removing one of the
 * defender's units, one at a time, until the pending count hits zero):
 * a missile hit ('missileCasualty', always exactly one), a normal round's
 * defender losses ('defenderCasualty'), and a normal round's attacker
 * losses ('attackerCasualty', removing the ACTIVE player's own unit
 * instead). Combat is a simultaneous exchange: by the time either normal
 * casualty step is reached, BOTH sides have already rolled for this round,
 * so a unit removed here already got its own roll in before dying. Once a
 * missile casualty or the defender's round casualties are all assigned, the
 * attacker's (already known from the same round's rolls, if any) are
 * assigned next; only once both are cleared does the round check for a
 * winner — if the defenders are now gone the region is captured by force
 * (same ownership-flip + Citizen Satisfaction penalty as an undefended
 * AttackCommand capture); if the attackers are gone instead (or both sides
 * are, a mutual wipeout), the attack fails and ownership is unchanged;
 * otherwise combat continues into the next round.
 *
 * A missile strike with no attacking units in the region ends right after its
 * one casualty (shared/standalone-strike.ts), without a capture.
 *
 * Sinking a transport (a naval battle's casualty happens to be a ship with
 * cargo) also destroys everything still embarked on it (PROJECT_RULES.md
 * section 30): those units never got a combat roll of their own (embarked
 * land/support cargo never fights, RulesEngine.isCombatParticipant) — they
 * just go down with the ship, removed alongside it in the same step rather
 * than lingering with a transportedBy pointing at a unit that no longer
 * exists.
 */
export class RemoveCasualtyCommand implements Command {
  readonly type = 'RemoveCasualty';

  constructor(
    private readonly playerId: string,
    private readonly regionId: string,
    private readonly unitInstanceId: string,
    private readonly unitCatalog: Readonly<Record<string, UnitDefinition>>,
    private readonly economyConfig: EconomyConfig,
    private readonly rules: RulesEngine = new RulesEngine(),
    private readonly factions: Readonly<Record<string, Faction>> = {},
  ) {}

  execute(state: GameState): CommandResult {
    const reject = (reason: string): CommandResult => ({
      state,
      events: [{ type: 'CombatRejected', playerId: this.playerId, reason }],
    });

    if (state.phase !== 'attack') {
      return reject('Combat can only be resolved during the Attack Phase');
    }
    if (state.activePlayerId !== this.playerId) {
      return reject('It is not your turn');
    }

    const combat = state.combats[this.regionId];
    const removesDefenderUnit = combat !== undefined && DEFENDER_CASUALTY_STEPS.includes(combat.step);
    if (!combat || (!removesDefenderUnit && combat.step !== 'attackerCasualty')) {
      return reject('No casualties are pending in this region');
    }
    const pendingCount = removesDefenderUnit ? combat.pendingDefenderCasualties : combat.pendingAttackerCasualties;
    if (pendingCount <= 0) {
      return reject('No casualties are pending in this region');
    }

    const unit = this.rules.getUnitInstance(state, this.unitInstanceId);
    if (!unit || unit.regionId !== this.regionId) {
      return reject(`Unknown unit "${this.unitInstanceId}" in this region`);
    }
    if (!this.rules.isCombatParticipant(unit, this.unitCatalog)) {
      return reject('That unit is embarked cargo and never fought — it cannot be chosen as a casualty');
    }
    const belongsToLosingSide = removesDefenderUnit
      ? this.isDefender(state, unit)
      : unit.ownerId === this.playerId;
    if (!belongsToLosingSide) {
      return reject('That unit is not part of the side taking losses');
    }

    const isTransport = (this.unitCatalog[unit.unitId]?.transportCapacity ?? 0) > 0;
    const nextUnits = state.units.filter(
      (candidate) =>
        candidate.id !== this.unitInstanceId && !(isTransport && candidate.transportedBy === this.unitInstanceId),
    );
    // Sinking a transport also removes its embarked air cargo, which can leave
    // fewer participants on the losing side than hits still owed — those
    // surplus hits are wasted rather than left waiting on a unit that no
    // longer exists.
    const survivingLosers = nextUnits.filter(
      (candidate) =>
        candidate.regionId === this.regionId &&
        this.rules.isCombatParticipant(candidate, this.unitCatalog) &&
        (removesDefenderUnit ? this.isDefender(state, candidate) : candidate.ownerId === this.playerId),
    ).length;
    const remaining = Math.min(pendingCount - 1, survivingLosers);

    // Keep the casualty around (instead of just vanishing) so the combat
    // board can still show it in its column's casualty slot for the rest of
    // this battle.
    const casualty: CombatCasualty = { instanceId: unit.id, unitId: unit.unitId };
    const attackerCasualties = removesDefenderUnit ? combat.attackerCasualties : [...combat.attackerCasualties, casualty];
    const defenderCasualties = removesDefenderUnit ? [...combat.defenderCasualties, casualty] : combat.defenderCasualties;

    const casualtyEvent: GameEngineEvent = {
      type: 'CasualtyRemoved',
      regionId: this.regionId,
      unitInstanceId: this.unitInstanceId,
    };

    if (remaining > 0) {
      const nextCombat: RegionCombat = {
        ...combat,
        pendingDefenderCasualties: removesDefenderUnit ? remaining : combat.pendingDefenderCasualties,
        pendingAttackerCasualties: removesDefenderUnit ? combat.pendingAttackerCasualties : remaining,
        attackerCasualties,
        defenderCasualties,
      };
      return {
        state: { ...state, units: nextUnits, combats: { ...state.combats, [this.regionId]: nextCombat } },
        events: [casualtyEvent],
      };
    }

    // Another launcher struck this region too: its missile comes before anything else.
    if (
      combat.step === 'missileCasualty' &&
      survivingLosers > 0 &&
      this.rules.hasPendingMissileStrike(state, this.regionId, this.playerId, this.unitCatalog)
    ) {
      const nextCombat: RegionCombat = {
        ...combat,
        step: 'missileChoice',
        pendingDefenderCasualties: 0,
        attackerCasualties,
        defenderCasualties,
      };
      return {
        state: { ...state, units: nextUnits, combats: { ...state.combats, [this.regionId]: nextCombat } },
        events: [casualtyEvent],
      };
    }

    const attackerIsPresent = nextUnits.some(
      (candidate) => candidate.regionId === this.regionId && candidate.ownerId === this.playerId,
    );
    if (combat.step === 'missileCasualty' && !attackerIsPresent) {
      const ended = endStandaloneStrike({ ...state, units: nextUnits }, this.regionId, this.playerId, 'hit');
      return { state: ended.state, events: [casualtyEvent, ended.event] };
    }

    // Missile casualties never touch the normal round counters — after the
    // last one, move straight into round 1 of normal combat.
    if (combat.step === 'missileCasualty' || combat.step === 'submarineSurpriseCasualty') {
      return this.checkWinnerOrContinue(
        state,
        nextUnits,
        combat,
        attackerCasualties,
        defenderCasualties,
        casualtyEvent,
        { step: 'attackerRoll', round: combat.round },
      );
    }

    // This side's normal-round casualties are all assigned. If the defender
    // just finished and the attacker still has casualties owed from the
    // same round's rolls, move on to those next; otherwise the round's
    // casualties are fully resolved and it's time to check for a winner.
    if (combat.step === 'defenderCasualty' && combat.pendingAttackerCasualties > 0) {
      const nextCombat: RegionCombat = {
        ...combat,
        pendingDefenderCasualties: 0,
        step: 'attackerCasualty',
        attackerCasualties,
        defenderCasualties,
      };
      return {
        state: { ...state, units: nextUnits, combats: { ...state.combats, [this.regionId]: nextCombat } },
        events: [casualtyEvent],
      };
    }

    return this.checkWinnerOrContinue(state, nextUnits, combat, attackerCasualties, defenderCasualties, casualtyEvent, {
      step: 'attackerRoll',
      round: combat.round + 1,
    });
  }

  /** A defender is any unit hostile to the active player — never a teammate who merely shares the region. */
  private isDefender(state: GameState, unit: GameState['units'][number]): boolean {
    return this.rules.isHostileTo(state, unit.ownerId, this.playerId, this.factions);
  }

  private checkWinnerOrContinue(
    state: GameState,
    nextUnits: GameState['units'],
    combat: RegionCombat,
    attackerCasualties: readonly CombatCasualty[],
    defenderCasualties: readonly CombatCasualty[],
    casualtyEvent: GameEngineEvent,
    continuation: { step: CombatStep; round: number },
  ): CommandResult {
    const regionUnits = nextUnits.filter(
      (candidate) =>
        candidate.regionId === this.regionId && this.rules.isCombatParticipant(candidate, this.unitCatalog),
    );
    const defendersRemain = regionUnits.some((candidate) => this.isDefender(state, candidate));
    const attackersRemain = regionUnits.some((candidate) => candidate.ownerId === this.playerId);
    const capturingAttackersRemain = regionUnits.some(
      (candidate) =>
        candidate.ownerId === this.playerId && this.unitCatalog[candidate.unitId]?.canCapture !== false,
    );

    // The attacker only takes the region by wiping the defenders while
    // surviving themselves — a mutual wipeout (both sides hit zero in the
    // same round) is a draw, and ownership stays with the defender exactly
    // like a simple repel. A naval battle (this.regionId is a sea zone, not
    // a Region) never "captures" anything — sea zones have no owner, so a
    // win there is a fleet victory, not a by-force annexation, and doesn't
    // carry the Citizen Satisfaction penalty a land capture does.
    if (!defendersRemain && attackersRemain) {
      if (!state.regions[this.regionId]) {
        return this.resolveNavalVictory(state, nextUnits, casualtyEvent);
      }
      if (!capturingAttackersRemain) {
        return this.resolveWithoutCapture(state, nextUnits, casualtyEvent);
      }
      return this.resolveCapture(state, nextUnits, casualtyEvent);
    }
    if (!attackersRemain) {
      const targetRegion = state.regions[this.regionId];
      // Rebels only take over what nobody else still holds: any other surviving
      // army keeps the region contested, and a region already theirs stays so.
      const isLeftToRebels =
        regionUnits.length > 0 && regionUnits.every((candidate) => candidate.ownerId === REBEL_OWNER_ID);
      if (targetRegion && isLeftToRebels && targetRegion.ownerId !== REBEL_OWNER_ID) {
        const previousOwnerId = targetRegion.ownerId;
        const nextPlayers = applyForceCaptureSatisfactionPenalty(
          state.players,
          REBEL_OWNER_ID,
          previousOwnerId,
          this.economyConfig,
        );
        const { [this.regionId]: _removed, ...remainingCombats } = state.combats;
        return {
          state: {
            ...state,
            units: nextUnits,
            players: nextPlayers,
            attackRecords: state.attackRecords.filter((record) => record.toRegionId !== this.regionId),
            missileDeclarations: this.clearMissileDeclaration(state),
            regions: {
              ...state.regions,
              [this.regionId]: {
                ...targetRegion,
                ownerId: REBEL_OWNER_ID,
                capturedOnTurn: state.turnNumber,
              },
            },
            combats: remainingCombats,
          },
          events: [
            casualtyEvent,
            {
              type: 'RegionCaptured',
              playerId: REBEL_OWNER_ID,
              regionId: this.regionId,
              previousOwnerId,
            },
            {
              type: 'RegionCombatResolved',
              regionId: this.regionId,
              attackerId: this.playerId,
              captured: false,
              attackerWon: false,
            },
          ],
        };
      }
      const { [this.regionId]: _removed, ...remainingCombats } = state.combats;
      return {
        state: this.resolvedState(state, nextUnits, remainingCombats),
        events: [
          casualtyEvent,
          {
            type: 'RegionCombatResolved',
            regionId: this.regionId,
            attackerId: this.playerId,
            captured: false,
            attackerWon: false,
          },
        ],
      };
    }

    const nextCombat: RegionCombat = {
      ...combat,
      pendingDefenderCasualties: 0,
      pendingAttackerCasualties: 0,
      step: continuation.step,
      round: continuation.round,
      attackerCasualties,
      defenderCasualties,
    };
    return {
      state: { ...state, units: nextUnits, combats: { ...state.combats, [this.regionId]: nextCombat } },
      events: [casualtyEvent],
    };
  }

  /** The defenders are gone, but the surviving attackers cannot hold ground (for example, a Fighter fighting alone). */
  private resolveWithoutCapture(
    state: GameState,
    nextUnits: GameState['units'],
    casualtyEvent: GameEngineEvent,
  ): CommandResult {
    const { [this.regionId]: _removed, ...remainingCombats } = state.combats;
    return {
      state: this.resolvedState(state, nextUnits, remainingCombats),
      events: [
        casualtyEvent,
        {
          type: 'RegionCombatResolved',
          regionId: this.regionId,
          attackerId: this.playerId,
          captured: false,
          attackerWon: true,
        },
      ],
    };
  }

  /** Defenders wiped out — the region flips to the attacker, same by-force penalties as an undefended AttackCommand capture. */
  private resolveCapture(
    state: GameState,
    nextUnits: GameState['units'],
    casualtyEvent: GameEngineEvent,
  ): CommandResult {
    const targetRegion = state.regions[this.regionId];
    const previousOwnerId = targetRegion?.ownerId ?? null;

    // Driving enemies out of an own or a teammate's region (rebels spawn right
    // inside a capital) restores order but is not a conquest — no ownership
    // flip, penalty, or capture event.
    if (previousOwnerId !== null && !this.rules.isHostileTo(state, previousOwnerId, this.playerId, this.factions)) {
      const { [this.regionId]: _cleared, ...combatsWithoutRegion } = state.combats;
      return {
        state: this.resolvedState(state, nextUnits, combatsWithoutRegion),
        events: [
          casualtyEvent,
          {
            type: 'RegionCombatResolved',
            regionId: this.regionId,
            attackerId: this.playerId,
            captured: true,
            attackerWon: true,
          },
        ],
      };
    }

    const nextRegions = targetRegion
      ? {
          ...state.regions,
          [this.regionId]: {
            ...targetRegion,
            ownerId: ownerAfterCapture(state, targetRegion, this.playerId, this.factions, this.rules),
            capturedOnTurn: state.turnNumber,
          },
        }
      : state.regions;

    const nextPlayers = applyForceCaptureSatisfactionPenalty(
      state.players,
      this.playerId,
      previousOwnerId,
      this.economyConfig,
    );

    const { [this.regionId]: _removed, ...remainingCombats } = state.combats;
    const events: readonly GameEngineEvent[] = [
      casualtyEvent,
      { type: 'RegionCaptured', playerId: this.playerId, regionId: this.regionId, previousOwnerId },
      {
        type: 'RegionCombatResolved',
        regionId: this.regionId,
        attackerId: this.playerId,
        captured: true,
        attackerWon: true,
      },
    ];
    return {
      state: {
        ...this.resolvedState(state, nextUnits, remainingCombats),
        regions: nextRegions,
        players: nextPlayers,
      },
      events,
    };
  }

  /** Defenders wiped out in a naval battle (sea zones have no owner) — just clears the fight, no ownership change and no by-force Citizen Satisfaction penalty. Surviving aircraft fly back (shared/aircraft-return.ts). */
  private resolveNavalVictory(
    state: GameState,
    nextUnits: GameState['units'],
    casualtyEvent: GameEngineEvent,
  ): CommandResult {
    const { [this.regionId]: _removed, ...remainingCombats } = state.combats;
    const returned = returnAircraftFromSea(
      { ...state, units: nextUnits },
      this.regionId,
      this.playerId,
      this.unitCatalog,
      this.factions,
      this.rules,
    );
    const events: readonly GameEngineEvent[] = [
      casualtyEvent,
      {
        type: 'RegionCombatResolved',
        regionId: this.regionId,
        attackerId: this.playerId,
        captured: true,
        attackerWon: true,
      },
      ...returned.events,
    ];
    return {
      state: this.resolvedState(state, returned.units, remainingCombats),
      events,
    };
  }

  private resolvedState(
    state: GameState,
    units: GameState['units'],
    combats: GameState['combats'],
  ): GameState {
    return {
      ...state,
      units,
      combats,
      attackRecords: state.attackRecords.filter((record) => record.toRegionId !== this.regionId),
      missileDeclarations: this.clearMissileDeclaration(state),
    };
  }

  private clearMissileDeclaration(state: GameState): GameState['missileDeclarations'] {
    const { [this.regionId]: _resolved, ...missileDeclarations } = state.missileDeclarations;
    return missileDeclarations;
  }
}
