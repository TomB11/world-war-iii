import { Command, CommandResult } from '../../interfaces/command';
import { GameEngineEvent } from '../../interfaces/game-events';
import { AttackRecord } from '../../models/attack-record.model';
import { EconomyConfig } from '../../models/economy-config.model';
import { Faction } from '../../models/faction.model';
import { GameState } from '../../models/game-state.model';
import { UnitDefinition } from '../../models/unit.model';
import { RulesEngine } from '../rules-engine';
import { AttackCommand } from './attack.command';

/**
 * Applies one map attack drop to several selected unit instances. Each unit
 * keeps its own movement and cancellation record. Defended targets use the
 * normal AttackCommand for every unit; after the first unit captures an
 * undefended target, the remaining selected units join that capture without
 * paying the satisfaction/capture penalty again.
 */
export class AttackUnitsCommand implements Command {
  readonly type = 'AttackUnits';

  constructor(
    private readonly playerId: string,
    private readonly unitInstanceIds: readonly string[],
    private readonly targetRegionId: string,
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
    const ids = [...new Set(this.unitInstanceIds)];
    if (ids.length === 0) {
      return reject('Select at least one unit to attack');
    }

    const hasDefenders =
      state.seaZones[this.targetRegionId] !== undefined ||
      state.units.some(
        (candidate) =>
          candidate.regionId === this.targetRegionId &&
          this.rules.isHostileTo(state, candidate.ownerId, this.playerId, this.factions),
      );

    if (hasDefenders) {
      return this.executeIndividually(state, ids);
    }

    const firstId = ids[0];
    if (!firstId) {
      return reject('Select at least one unit to attack');
    }
    const first = new AttackCommand(
      this.playerId,
      firstId,
      this.targetRegionId,
      this.unitCatalog,
      this.economyConfig,
      this.factions,
      this.rules,
    ).execute(state);
    if (first.state === state) {
      return first;
    }

    let nextState = first.state;
    const events: GameEngineEvent[] = [...first.events];
    const records: AttackRecord[] = [...nextState.attackRecords];
    const nextUnits = [...nextState.units];

    for (const unitInstanceId of ids.slice(1)) {
      const unit = this.rules.getUnitInstance(state, unitInstanceId);
      if (!unit || unit.ownerId !== this.playerId) {
        return reject(`Unknown unit "${unitInstanceId}"`);
      }
      if (!this.rules.canAttackAgain(state, unit, this.unitCatalog, this.factions)) {
        return reject('A selected unit has already attacked this turn');
      }
      const reach = this.rules.getReachableAttacks(state, unit, this.unitCatalog, this.factions);
      const cost = reach.get(this.targetRegionId);
      if (cost === undefined) {
        return reject(`"${this.targetRegionId}" is not a legal attack target for all selected units`);
      }
      const index = nextUnits.findIndex((candidate) => candidate.id === unitInstanceId);
      if (index < 0) {
        return reject(`Unknown unit "${unitInstanceId}"`);
      }
      nextUnits[index] = {
        ...nextUnits[index],
        regionId: this.targetRegionId,
        movesRemaining: nextUnits[index].movesRemaining - cost,
        hasFoughtThisTurn: true,
      };
      records.push({
        kind: 'unopposed',
        unitInstanceId,
        fromRegionId: unit.regionId,
        toRegionId: this.targetRegionId,
        movesBefore: unit.movesRemaining,
        hadFoughtBefore: unit.hasFoughtThisTurn,
      });
      events.push({
        type: 'UnitMoved',
        unitInstanceId,
        fromRegionId: unit.regionId,
        toRegionId: this.targetRegionId,
      });
    }

    nextState = { ...nextState, units: nextUnits, attackRecords: records };
    return { state: nextState, events };
  }

  private executeIndividually(state: GameState, ids: readonly string[]): CommandResult {
    let nextState = state;
    const events: GameEngineEvent[] = [];
    for (const unitInstanceId of ids) {
      const result = new AttackCommand(
        this.playerId,
        unitInstanceId,
        this.targetRegionId,
        this.unitCatalog,
        this.economyConfig,
        this.factions,
        this.rules,
      ).execute(nextState);
      if (result.state === nextState) {
        return { state, events: result.events };
      }
      nextState = result.state;
      events.push(...result.events);
    }
    return { state: nextState, events };
  }
}
