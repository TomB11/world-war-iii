import { PurchaseUnitCommand } from './purchase-unit.command';
import { player, region, testState, unitDef } from '../test-fixtures';

describe('PurchaseUnitCommand capital lockdown', () => {
  const catalog = { infantry: unitDef({ id: 'infantry', cost: 5 }) };
  const factions = {
    p1: {
      id: 'p1',
      name: 'P1',
      color: '#fff',
      capitalRegionId: 'capital',
      teamId: 'west',
      startTreasury: 0,
    },
  };

  it('rejects purchases while the capital is not controlled by its faction', () => {
    const state = testState({
      phase: 'buyUnits',
      activePlayerId: 'p1',
      regions: { capital: region({ id: 'capital', ownerId: 'rebels' }) },
      players: [player({ id: 'p1', treasury: 20 })],
    });

    const result = new PurchaseUnitCommand('p1', 'infantry', 1, catalog, factions).execute(state);

    expect(result.state).toBe(state);
    expect(result.events).toEqual([
      {
        type: 'PurchaseRejected',
        playerId: 'p1',
        reason: 'New units cannot be purchased until your capital region is recaptured',
      },
    ]);
  });
});
