import { must, player, region, testState, unitInstance } from '../test-fixtures';
import { AiDecisionEngine } from './ai-decision-engine';
import { aiContext } from './ai-test-fixtures';

describe('AiDecisionEngine movement', () => {
  const engine = new AiDecisionEngine();
  const players = ['p1', 'p3'].map((id) => player({ id }));

  it('spreads idle units over several threatened borders instead of stacking them on one', () => {
    const state = testState({
      phase: 'tacticalMoves',
      players,
      regions: {
        base: region({ id: 'base', ownerId: 'p1', neighbors: ['north', 'south'] }),
        north: region({ id: 'north', ownerId: 'p1', value: 3, neighbors: ['base', 'enemy-n'] }),
        south: region({ id: 'south', ownerId: 'p1', value: 3, neighbors: ['base', 'enemy-s'] }),
        'enemy-n': region({ id: 'enemy-n', ownerId: 'p3', value: 3, neighbors: ['north'] }),
        'enemy-s': region({ id: 'enemy-s', ownerId: 'p3', value: 3, neighbors: ['south'] }),
      },
      units: [
        ...Array.from({ length: 8 }, (_, index) =>
          unitInstance({ id: `a${index}`, unitId: 'infantry', ownerId: 'p1', regionId: 'base' }),
        ),
        ...['enemy-n', 'enemy-s'].flatMap((regionId) =>
          [0, 1].map((index) => unitInstance({ id: `${regionId}${index}`, unitId: 'tank', ownerId: 'p3', regionId })),
        ),
      ],
    });
    const moves = engine.planTacticalMoves(aiContext(state));
    const to = (regionId: string): number => moves.filter((move) => move.regionId === regionId).length;
    expect(to('north')).toBeGreaterThanOrEqual(2);
    expect(to('south')).toBeGreaterThanOrEqual(2);
  });

  it('sends an empty transport to troops waiting on a coast, boards them and sails for a foreign shore', () => {
    const zone = (id: string, neighbors: string[], adjacentRegionIds: string[]) => ({
      id,
      label: id,
      position: { x: 0, y: 0 },
      neighbors,
      adjacentRegionIds,
    });
    const state = testState({
      phase: 'tacticalMoves',
      players,
      regions: {
        island: region({ id: 'island', ownerId: 'p1' }),
        shore: region({ id: 'shore', ownerId: 'p3', value: 6 }),
      },
      seaZones: {
        s1: zone('s1', ['s2'], []),
        s2: zone('s2', ['s1', 's3'], ['island']),
        s3: zone('s3', ['s2', 's4'], []),
        s4: zone('s4', ['s3'], ['shore']),
      },
      units: [
        unitInstance({ id: 'ship', unitId: 'land-transport', ownerId: 'p1', regionId: 's1', movesRemaining: 2 }),
        unitInstance({ id: 'i1', unitId: 'infantry', ownerId: 'p1', regionId: 'island' }),
        unitInstance({ id: 'i2', unitId: 'infantry', ownerId: 'p1', regionId: 'island' }),
      ],
    });
    const ship = must(state.units[0], 'ship');
    expect(engine.planTransportOrder(aiContext(state), ship)).toEqual({
      transportId: 'ship',
      landings: [],
      pickupZoneId: 's2',
      boardingUnitIds: ['i1', 'i2'],
      sailToZoneId: 's3',
    });
  });

  it('has idle Fighters fly out to a carrier that cannot reach their coast', () => {
    const zone = (id: string, neighbors: string[], adjacentRegionIds: string[]) => ({
      id, label: id, position: { x: 0, y: 0 }, neighbors, adjacentRegionIds,
    });
    const state = testState({
      phase: 'tacticalMoves',
      players,
      regions: {
        island: region({ id: 'island', ownerId: 'p1' }),
        shore: region({ id: 'shore', ownerId: 'p3', value: 6 }),
      },
      seaZones: {
        s1: zone('s1', ['s2'], ['island']),
        s2: zone('s2', ['s1', 's3'], []),
        s3: zone('s3', ['s2', 's4'], []),
        s4: zone('s4', ['s3', 's5'], []),
        s5: zone('s5', ['s4', 's6'], []),
        s6: zone('s6', ['s5'], ['shore']),
      },
      units: [
        unitInstance({ id: 'carrier', unitId: 'aircraft-carrier', ownerId: 'p1', regionId: 's3', movesRemaining: 1 }),
        unitInstance({ id: 'f1', unitId: 'fighter', ownerId: 'p1', regionId: 'island', movesRemaining: 4 }),
      ],
    });

    const order = engine.planTransportOrder(aiContext(state), must(state.units[0], 'carrier'));

    expect(order).toEqual(jasmine.objectContaining({ pickupZoneId: 's3', boardingUnitIds: ['f1'], sailToZoneId: 's4' }));
  });
});
