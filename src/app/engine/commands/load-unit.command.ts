import { Command, CommandResult } from '../../interfaces/command';
import { GameState } from '../../models/game-state.model';
import { GameEngineEvent } from '../../interfaces/game-events';
import { UnitDefinition } from '../../models/unit.model';
import { Faction } from '../../models/faction.model';
import { RulesEngine } from '../rules-engine';
import { MOVEMENT_PHASES } from '../../core/constants/game.constants';

/**
 * Embarks a unit onto an own or a teammate's transport off its coast, or for aircraft anywhere
 * within flying range (PROJECT_RULES.md sections 24/28-30). Every ship declares exact passenger ids and weighted
 * slot costs in units.json, so both command validation and UI targeting use
 * the same data-driven capacity rules.
 */
export class LoadUnitCommand implements Command {
  readonly type = 'LoadUnit';

  constructor(
    private readonly playerId: string,
    private readonly unitInstanceId: string,
    private readonly transportInstanceId: string,
    private readonly unitCatalog: Readonly<Record<string, UnitDefinition>>,
    private readonly factions: Readonly<Record<string, Faction>>,
    private readonly rules: RulesEngine = new RulesEngine(),
  ) {}

  execute(state: GameState): CommandResult {
    const reject = (reason: string): CommandResult => ({
      state,
      events: [{ type: 'MovementRejected', playerId: this.playerId, reason }],
    });

    if (!MOVEMENT_PHASES.includes(state.phase)) {
      return reject('Loading is only allowed during the Attack Moves or Tactical Moves phase');
    }

    if (state.activePlayerId !== this.playerId) {
      return reject('It is not your turn');
    }

    const unit = this.rules.getUnitInstance(state, this.unitInstanceId);
    const transport = this.rules.getUnitInstance(state, this.transportInstanceId);
    if (!unit || unit.ownerId !== this.playerId || !transport) {
      return reject('Unknown unit or transport');
    }
    if (this.rules.isHostileTo(state, transport.ownerId, this.playerId, this.factions)) {
      return reject('Units can only board your own ships and those of your allies');
    }

    if (unit.transportedBy !== null) {
      return reject('Unit is already embarked');
    }

    if (unit.hasFoughtThisTurn) {
      return reject('A unit that has already fought this turn cannot board a transport');
    }

    const boardingCost = this.rules.getBoardingCosts(state, unit, this.unitCatalog).get(transport.regionId);
    if (boardingCost === undefined) {
      return reject(
        this.unitCatalog[unit.unitId]?.category === 'air'
          ? 'The ship is out of flying range'
          : 'The transport must be in a sea zone bordering the unit to load it',
      );
    }

    const unitDef = this.unitCatalog[unit.unitId];
    const transportDef = this.unitCatalog[transport.unitId];
    if (!unitDef || !transportDef || transportDef.transportCapacity <= 0) {
      return reject('Target is not a transport');
    }

    if (unitDef.transportCapacity > 0) {
      return reject('Transports cannot be loaded onto other transports');
    }

    const isAirPassenger = unitDef.category === 'air';
    const isLandPassenger = unitDef.category === 'land' || unitDef.category === 'support';
    if (!isAirPassenger && !isLandPassenger) {
      return reject(`${unitDef.name} cannot be transported`);
    }

    if (
      transportDef.transportAllowedUnitIds &&
      !transportDef.transportAllowedUnitIds.includes(unit.unitId)
    ) {
      return reject(
        `${unitDef.name} cannot be loaded onto ${transportDef.name}; this ship accepts only ${transportDef.transportAllowedUnitIds
          .map((unitId) => this.unitCatalog[unitId]?.name ?? unitId)
          .join(', ')}.`,
      );
    }

    if (isAirPassenger && unitDef.requiresCarrier && !transportDef.transportAcceptsFighters) {
      return reject(`${unitDef.name} cannot be loaded onto ${transportDef.name}; Fighters require an Aircraft Carrier.`);
    }

    if (!this.rules.canLoadUnitOntoTransport(state, unit, transport, this.unitCatalog)) {
      return reject(
        `${transportDef.name} has no free ${isAirPassenger ? 'air' : 'land'} slot capacity for ${unitDef.name}.`,
      );
    }

    // The passenger boards the ship: it now rides in the transport's sea
    // zone and moves with it (MoveUnitCommand keeps embarked units in sync).
    const nextUnits = state.units.map((candidate) =>
      candidate.id === this.unitInstanceId
        ? {
            ...candidate,
            transportedBy: this.transportInstanceId,
            regionId: transport.regionId,
            movesRemaining: candidate.movesRemaining - boardingCost,
          }
        : candidate,
    );

    const events: readonly GameEngineEvent[] = [
      {
        type: 'UnitLoaded',
        unitInstanceId: this.unitInstanceId,
        transportInstanceId: this.transportInstanceId,
      },
    ];
    const tacticalMoveRecords = [
      ...(state.tacticalMoveRecords ?? []),
      {
        unitInstanceId: this.unitInstanceId,
        fromRegionId: unit.regionId,
        toRegionId: transport.regionId,
        movesBefore: unit.movesRemaining,
        boardedTransportId: this.transportInstanceId,
      },
    ];
    return { state: { ...state, units: nextUnits, tacticalMoveRecords }, events };
  }
}
