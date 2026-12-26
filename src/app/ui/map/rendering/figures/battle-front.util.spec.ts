import { battleFront } from './battle-front.util';
import { BATTLE_FRONT } from './firefight.constants';

const FLAG = { x: 190, y: 95, width: 20, height: 10 };
const TARGET = { x: 200, y: 100 };

describe('battle front', () => {
  it('stands just outside the flag, with the attackers further out than the defenders', () => {
    const { attackers, defenders } = battleFront({ x: 0, y: 100 }, TARGET, FLAG, 1);
    expect(defenders.x).toBeCloseTo(190 - BATTLE_FRONT.defenders);
    expect(attackers.x).toBeCloseTo(defenders.x - BATTLE_FRONT.noMansLand);
    expect(attackers.y).toBeCloseTo(100);
  });

  it('leaves the attackers part of a short arrow to march on', () => {
    const { attackers, defenders } = battleFront({ x: 180, y: 100 }, TARGET, FLAG, 1);
    expect(attackers.x - 180).toBeCloseTo(20 * BATTLE_FRONT.minApproach);
    expect(defenders.x).toBeLessThanOrEqual(TARGET.x);
  });

  it('survives an arrow without any length', () => {
    expect(battleFront(TARGET, TARGET, FLAG, 1).attackers).toEqual(TARGET);
  });
});
