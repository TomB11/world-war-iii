import { winChancePercent, winningRolls } from './winning-rolls.util';

describe('winning rolls', () => {
  it('names a single winning number or the whole range', () => {
    expect(winningRolls(1)).toBe('1');
    expect(winningRolls(3)).toBe('1–3');
    expect(winningRolls(9)).toBe('1–6');
  });

  it('gives the chance in whole percent', () => {
    expect(winChancePercent(1)).toBe(17);
    expect(winChancePercent(3)).toBe(50);
    expect(winChancePercent(9)).toBe(100);
  });
});
