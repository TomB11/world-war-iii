import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { GameEngineEvent } from '../../interfaces/game-events';
import { UnitDefinition } from '../../models/unit.model';
import { Faction } from '../../models/faction.model';
import { MissileResult, RegionCombat } from '../../models/region-combat.model';
import { RulesEngine } from '../rules-engine';
import { hasInterceptor, resolveMissileStrike } from './shared/missile-resolution';
import { endStandaloneStrike } from './shared/standalone-strike';

/**
 * Rolls the missile a player armed via SelectMissileCommand (PROJECT_RULES.md
 * section 15) — the second of two clicks; the launcher itself never moved,
 * see AttackCommand and GameState.missileDeclarations. Missiles resolve
 * before any other combat in the Attack Phase — this is always the first
 * thing that can happen in a fresh battle that has one pending (see
 * RulesEngine.hasPendingMissileStrike). When several launchers struck the same
 * region, the missile sub-phase repeats once per launcher.
 *
 * Resolved in one click: the attacker first rolls against the missile's own
 * attack value (Missile A hits on <= 2, Missile B on <= 4, both data-driven
 * from units.json, never hardcoded). Only on a hit, and only if the defender
 * has their own Rocket System in the target region or an adjacent one, an
 * interception die is rolled for them (<= 2 shoots the missile down, same
 * hot-seat convention used for every other "roll for the other side" step
 * this game). A surviving hit leaves exactly one casualty pending
 * for the defender to choose (RemoveCasualtyCommand, step 'missileCasualty');
 * a miss or interception moves on to the next launcher's missile, then into
 * normal combat, or ends the battle when the strike stood alone (no own units
 * in the region). The missile
 * is removed from Reserve either way, per section 15.
 */
export class FireMissileCommand implements Command {
  readonly type = 'FireMissile';

  constructor(
    private readonly playerId: string,
    private readonly regionId: string,
    private readonly unitCatalog: Readonly<Record<string, UnitDefinition>>,
    private readonly rules: RulesEngine = new RulesEngine(),
    private readonly factions: Readonly<Record<string, Faction>> = {},
  ) {}

  execute(state: GameState): CommandResult {
    const reject = (reason: string): CommandResult => ({
      state,
      events: [{ type: 'CombatRejected', playerId: this.playerId, reason }],
    });

    if (state.phase !== 'attack') {
      return reject('Missiles can only be fired during the Attack Phase');
    }
    if (state.activePlayerId !== this.playerId) {
      return reject('It is not your turn');
    }

    const regionUnits = state.units.filter((unit) => unit.regionId === this.regionId);
    const isStandalone = this.rules.isStandaloneStrikePending(state, this.regionId, this.playerId, this.unitCatalog, this.factions);
    const hasAttackers = isStandalone || regionUnits.some((unit) => unit.ownerId === this.playerId);
    const defenders = regionUnits.filter((unit) => this.rules.isHostileTo(state, unit.ownerId, this.playerId, this.factions));
    if (!hasAttackers || defenders.length === 0) {
      return reject('This region has no pending battle');
    }

    const combat = state.combats[this.regionId];
    if (!combat || combat.step !== 'missileRoll' || !combat.armedMissileUnitId) {
      return reject('No armed missile is pending in this region');
    }
    const missileUnitId = combat.armedMissileUnitId;

    const missileDef = this.unitCatalog[missileUnitId];
    if (!missileDef || missileDef.category !== 'missile') {
      return reject(`Unknown missile type "${missileUnitId}"`);
    }

    const player = this.rules.getPlayer(state, this.playerId);
    const reserveEntry = player?.reserve.find((entry) => entry.unitId === missileUnitId);
    if (!player || !reserveEntry || reserveEntry.quantity <= 0) {
      return reject(`You have no "${missileDef.name}" in Reserve`);
    }

    const nextPlayers = state.players.map((candidate) =>
      candidate.id === this.playerId
        ? {
            ...candidate,
            reserve: candidate.reserve
              .map((entry) => (entry.unitId === missileUnitId ? { ...entry, quantity: entry.quantity - 1 } : entry))
              .filter((entry) => entry.quantity > 0),
          }
        : candidate,
    );

    // Interception: only possible if the defender has their own missile
    // launcher in the target region or a neighboring one.
    const interceptorPresent = hasInterceptor(state, this.regionId, this.playerId, this.unitCatalog, this.rules, this.factions);
    const resolution = resolveMissileStrike(state.randomSeed, missileDef.attack, interceptorPresent);

    const missileResult: MissileResult = {
      missileId: missileUnitId,
      interceptRoll: resolution.interceptRoll,
      attackRoll: resolution.attackRoll,
      outcome: resolution.outcome,
    };
    // This launcher's strike is spent. The (possibly empty) list stays until the battle ends.
    const [launcherUnitInstanceId, ...waitingLauncherIds] = state.missileDeclarations[this.regionId] ?? [];
    const spentState: GameState = {
      ...state,
      randomSeed: resolution.nextSeed,
      players: nextPlayers,
      missileDeclarations: { ...state.missileDeclarations, [this.regionId]: waitingLauncherIds },
    };
    const hasNextMissile = this.rules.hasPendingMissileStrike(spentState, this.regionId, this.playerId, this.unitCatalog);
    const nextCombat: RegionCombat = {
      ...combat,
      step: resolution.outcome === 'hit' ? 'missileCasualty' : hasNextMissile ? 'missileChoice' : 'attackerRoll',
      pendingDefenderCasualties: resolution.outcome === 'hit' ? 1 : 0,
      armedMissileUnitId: null,
      missileResult,
    };

    // The launcher never physically enters the battle (PROJECT_RULES.md
    // section 15) — its region only lives in missileDeclarations, purely so
    // the map can animate a projectile traveling from there to the battle.
    const launcherRegionId = launcherUnitInstanceId
      ? this.rules.getUnitInstance(state, launcherUnitInstanceId)?.regionId
      : undefined;
    const events: readonly GameEngineEvent[] = [
      { type: 'CombatRoundRolled', regionId: this.regionId },
      {
        type: 'MissileStrikeResolved',
        regionId: this.regionId,
        missileId: missileUnitId,
        attackRoll: resolution.attackRoll,
        outcome: resolution.outcome,
      },
      ...(launcherRegionId ? [{ type: 'MissileFired' as const, regionId: this.regionId, launcherRegionId }] : []),
    ];
    const firedState: GameState = {
      ...spentState,
      combats: { ...state.combats, [this.regionId]: nextCombat },
    };
    // With no units of its own in the region, nothing is left to fight on with after the last missile.
    if (isStandalone && resolution.outcome !== 'hit' && !hasNextMissile) {
      const outcome = combat.defenderCasualties.length > 0 ? 'hit' : resolution.outcome;
      const ended = endStandaloneStrike(firedState, this.regionId, this.playerId, outcome);
      return { state: ended.state, events: [...events, ended.event] };
    }
    return { state: firedState, events };
  }
}
