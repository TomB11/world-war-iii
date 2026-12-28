import { AdvancePhaseCommand } from './advance-phase.command';
import { MoveUnitCommand } from './move-unit.command';
import { RulesEngine } from '../rules-engine';
import { SeaZone } from '../../models/sea-zone.model';
import { must, testState, unitDef, unitInstance } from '../test-fixtures';

describe('AdvancePhaseCommand', () => {
  const catalog = {
    destroyer: unitDef({ id: 'destroyer', category: 'naval', movement: 2 }),
    helicopter: unitDef({ id: 'helicopter', category: 'air', movement: 3 }),
  };
  const seaZone = (id: string, neighbors: string[]): SeaZone => ({
    id,
    label: id,
    position: { x: 0, y: 0 },
    neighbors,
    adjacentRegionIds: [],
  });

  it('ends the movement of ships that sailed during Attack Moves, but not of others', () => {
    const start = testState({
      phase: 'attackMoves',
      activePlayerId: 'p1',
      seaZones: { west: seaZone('west', ['east']), east: seaZone('east', ['west']) },
      units: [
        unitInstance({ id: 'sailed', unitId: 'destroyer', ownerId: 'p1', regionId: 'west', movesRemaining: 2 }),
        unitInstance({ id: 'waiting', unitId: 'destroyer', ownerId: 'p1', regionId: 'west', movesRemaining: 2 }),
        unitInstance({ id: 'passenger', unitId: 'helicopter', ownerId: 'p1', regionId: 'west', transportedBy: 'waiting', movesRemaining: 1 }),
        unitInstance({ id: 'foreign', unitId: 'destroyer', ownerId: 'p2', regionId: 'east', movesRemaining: 1 }),
      ],
    });
    const sailed = new MoveUnitCommand('p1', 'sailed', 'east', catalog, {}).execute({ ...start, units: start.units.slice(0, 3) }).state;
    const advance = (state: typeof start) => new AdvancePhaseCommand('p1', catalog).execute(state).state;
    const tactical = advance(advance({ ...sailed, units: [...sailed.units, { ...start.units[3], regionId: 'far' }] }));

    expect(tactical.phase).toBe('tacticalMoves');
    expect(tactical.units.map((unit) => [unit.id, unit.movesRemaining])).toEqual([
      ['sailed', 0],
      ['waiting', 2],
      ['passenger', 1],
      ['foreign', 1],
    ]);
    const destinations = (id: string) =>
      new RulesEngine().getTacticalMoveDestinations(tactical, must(tactical.units.find((unit) => unit.id === id), id), catalog, {});
    expect(destinations('sailed')).toEqual([]);
    expect(destinations('waiting')).toEqual(['east']);
  });
});
