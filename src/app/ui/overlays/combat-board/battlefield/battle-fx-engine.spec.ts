import { BattleShot } from '../../../../interfaces/battle-fx';
import { BattleFxEngine, BattleImpact } from './battle-fx-engine';

describe('BattleFxEngine', () => {
  const setup = () => {
    const impacts: BattleImpact[] = [];
    const engine = new BattleFxEngine((impact) => impacts.push(impact));
    const run = (ms: number): void => {
      for (let passed = 0; passed < ms; passed += 16) {
        engine.update(16, 1000, 700);
      }
    };
    return { engine, impacts, run };
  };
  const shot = (overrides: Partial<BattleShot> = {}): BattleShot => ({
    weapon: 'shell', from: { x: 500, y: 100 }, to: { x: 300, y: 600 }, hit: true, delayMs: 0, ...overrides,
  });

  it('lands a shot at its target, after its delay', () => {
    const { engine, impacts, run } = setup();
    engine.fire(shot({ delayMs: 200 }));
    run(200);
    expect(impacts).toEqual([]);
    expect(engine.isQuiet).toBeFalse();
    run(400);
    expect(impacts).toEqual([jasmine.objectContaining({ x: 300, y: 600 })]);
    expect(engine.isQuiet).toBeTrue();
  });

  it('blows an intercepted missile up in the air, so it never reaches the ground', () => {
    const { engine, impacts, run } = setup();
    engine.fire(shot({ weapon: 'missile', interceptedFrom: { x: 400, y: 650 } }));
    run(1500);
    expect(impacts).toEqual([]);
    expect(engine.isQuiet).toBeTrue();
  });

  it('drops everything in flight when cleared', () => {
    const { engine, impacts, run } = setup();
    engine.fire(shot());
    engine.clear();
    run(1000);
    expect(impacts).toEqual([]);
  });
});
