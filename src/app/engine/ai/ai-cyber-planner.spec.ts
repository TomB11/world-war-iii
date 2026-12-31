import { GameState } from '../../models/game-state.model';
import { player, region, testState } from '../test-fixtures';
import { expectedLoot, pickHackTarget, planCyberAction } from './ai-cyber-planner';
import { aiContext } from './ai-test-fixtures';

describe('AI cyber planning', () => {
  const context = (state: Partial<GameState>) => aiContext(testState({ phase: 'cyberAttack', ...state }));

  it('hacks the richest rival whatever its Hack Level, and never a teammate', () => {
    const players = [
      player({ id: 'p1' }),
      player({ id: 'p2', treasury: 500, hackLevel: 4 }),
      player({ id: 'p3', treasury: 90, hackLevel: 1 }),
      player({ id: 'p4', treasury: 20, hackLevel: 4 }),
    ];
    expect(pickHackTarget(context({ players }))).toBe('p3');
    expect(expectedLoot(1, players[2], 2)).toBeCloseTo(7 / 6, 10);
    expect(expectedLoot(3, players[2], 2)).toBeCloseTo(7 / 2, 10);
  });

  it('finishes a neutral region it has already started on, even next to an untouched richer one', () => {
    const plan = planCyberAction(
      context({
        players: [player({ id: 'p1' }), player({ id: 'p3' })],
        regions: {
          home: region({ id: 'home', ownerId: 'p1', neighbors: ['started', 'richer'] }),
          started: region({ id: 'started', value: 3, influenceTokens: { p1: 1 }, neighbors: ['home'] }),
          richer: region({ id: 'richer', value: 4, neighbors: ['home'] }),
        },
      }),
    );
    expect(plan).toEqual({ action: 'influence', targetRegionId: 'started' });
  });

  it('leaves a region its teammate is working on alone', () => {
    const plan = planCyberAction(
      context({
        players: [player({ id: 'p1' }), player({ id: 'p2' })],
        regions: { shared: region({ id: 'shared', value: 6, influenceTokens: { p2: 1 } }) },
      }),
    );
    expect(plan).toBeNull();
  });

  it('does not waste money on a hopeless hack but uses free sabotage', () => {
    const plan = planCyberAction(
      context({
        players: [player({ id: 'p1' }), player({ id: 'p3', treasury: 50, hackLevel: 4 })],
        regions: { plant: region({ id: 'plant', ownerId: 'p3', factory: 6 }) },
      }),
    );
    expect(plan).toEqual({ action: 'sabotage', targetPlayerId: 'p3', targetRegionId: 'plant' });
  });

  describe('Hack Level', () => {
    const plan = (own: { treasury: number; hackLevel: number }) =>
      planCyberAction(context({ players: [player({ id: 'p1', ...own }), player({ id: 'p3', treasury: 50 })] }));

    it('is raised when there is money left for it', () => {
      expect(plan({ treasury: 10, hackLevel: 1 })).toEqual({ action: 'upgradeHackLevel' });
      expect(plan({ treasury: 9, hackLevel: 1 })).toBeNull();
    });

    it('is used for hacking once it is at its highest', () => {
      expect(plan({ treasury: 50, hackLevel: 3 })).toEqual({ action: 'hack', targetPlayerId: 'p3' });
    });
  });

  it('never sabotages on a difficulty that does not allow it', () => {
    const allowed = context({
      players: [player({ id: 'p1' }), player({ id: 'p3', treasury: 50, hackLevel: 4 })],
      regions: { plant: region({ id: 'plant', ownerId: 'p3', factory: 6 }) },
    });
    expect(planCyberAction({ ...allowed, canSabotage: false })).toBeNull();
  });
});
