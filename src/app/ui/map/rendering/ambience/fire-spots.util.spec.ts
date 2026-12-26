import { pickFireSpots } from './fire-spots.util';

describe('pickFireSpots', () => {
  const center = { x: 100, y: 100 };
  /** Sea to the west of the flag. */
  const isWater = ({ x }: { x: number }): boolean => x < 100;

  it('keeps the fires of a land battle on land and those of a naval battle on water', () => {
    const onLand = pickFireSpots(center, false, 3, isWater);
    const atSea = pickFireSpots(center, true, 3, isWater);
    expect(onLand.length).toBe(3);
    expect(onLand.some(isWater)).toBeFalse();
    expect(atSea.length).toBe(3);
    expect(atSea.every(isWater)).toBeTrue();
  });

  it('still burns next to the flag of a tiny island', () => {
    expect(pickFireSpots(center, false, 3, () => true).length).toBe(1);
  });
});
