import { AttackTrajectory } from '../../../../interfaces/map-types';
import { unitInstance } from '../../../../engine/test-fixtures';
import { MARCH_MS, VictoryMarches, marchesOf } from './marches.util';

const unit = (id: string, regionId: string, transportedBy: string | null = null) =>
  unitInstance({ id, unitId: 'infantry', ownerId: 'p1', regionId, transportedBy });
const move = (id: number, unitInstanceId: string, startedAt: number) => ({ id, unitInstanceId, fromRegionId: 'a', toRegionId: 'b', startedAt });

describe('marches', () => {
  it('puts units sent the same way together into one column, but not later ones', () => {
    const units = { b: [unit('u1', 'b'), unit('u2', 'b'), unit('u3', 'b')] };
    const marches = marchesOf([move(1, 'u1', 0), move(2, 'u2', 5), move(3, 'u3', 900)], units, new Set());
    expect(marches.map((march) => march.units.map(({ id }) => id))).toEqual([['u1', 'u2'], ['u3']]);
  });

  it('leaves out cargo, units shown elsewhere and units that are gone', () => {
    const units = { b: [unit('u1', 'b', 'ship'), unit('u2', 'b')] };
    expect(marchesOf([move(1, 'u1', 0), move(2, 'u2', 0), move(3, 'u3', 0)], units, new Set(['u2']))).toEqual([]);
  });

  describe('after a victory', () => {
    const battle: AttackTrajectory = {
      fromRegionId: 'a',
      toRegionId: 'b',
      captured: false,
      units: [unit('u1', 'b'), unit('u2', 'b')],
      defenders: [unitInstance({ id: 'd1', unitId: 'tank', ownerId: 'p2', regionId: 'b' })],
    };

    it('lets the survivors march in once the battle window is closed', () => {
      const marches = new VictoryMarches();
      const survivors = { b: [unit('u2', 'b')] };
      expect(marches.update([battle], { b: battle.units }, false, 0)).toEqual([]);
      expect(marches.update([], survivors, true, 100)).toEqual([]);
      const [march] = marches.update([], survivors, false, 200);
      expect(march?.units.map(({ id }) => id)).toEqual(['u2']);
      expect(marches.update([], survivors, false, 200 + MARCH_MS)).toEqual([]);
    });

    it('stays quiet when the attack was called off or lost', () => {
      const marches = new VictoryMarches();
      marches.update([battle], { b: battle.units }, false, 0);
      expect(marches.update([], { a: [unit('u1', 'a')], b: [] }, false, 100)).toEqual([]);
    });
  });
});
