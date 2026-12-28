import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DataLoaderService, InitialGameData } from '../../../services/data-loader.service';
import { CombatStore } from '../../../state/combat/combat.store';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { GameState } from '../../../models/game-state.model';
import { aiConfig, faction, player, region, testState, unitDef, unitInstance, TEST_ECONOMY_CONFIG } from '../../../engine/test-fixtures';
import { BattlefieldComponent } from './battlefield/battlefield.component';
import { CombatBoardComponent } from './combat-board.component';
import { AUTOMATIC_MISSILE_CASUALTY_MS, MISSILE_FLIGHT_MS, MISSILE_RESULT_MS } from './combat-board.constants';

describe('CombatBoardComponent', () => {
  /** A missile that always hits (attack 6) or never does (attack 0), supporting one attacker against two defenders. */
  const open = (missileAttack: number, [attacker, ...defenders]: readonly [string, ...string[]] = ['infantry', 'infantry', 'infantry'], state: Partial<GameState> = {}): ComponentFixture<CombatBoardComponent> => {
    const data: InitialGameData = {
      gameState: testState({
        phase: 'attack',
        players: [player({ id: 'p1', reserve: [{ unitId: 'missile-a', quantity: 1 }] }), player({ id: 'p2' })],
        regions: {
          home: region({ id: 'home', ownerId: 'p1', neighbors: ['front'] }),
          front: region({ id: 'front', ownerId: 'p2', neighbors: ['home'] }),
        },
        units: [
          unitInstance({ id: 'rocket', unitId: 'rocket-system', ownerId: 'p1', regionId: 'home' }),
          unitInstance({ id: 'atk', unitId: attacker, ownerId: 'p1', regionId: 'front' }),
          ...defenders.map((unitId, index) =>
            unitInstance({ id: `def-${index + 1}`, unitId, ownerId: 'p2', regionId: 'front' }),
          ),
        ],
        missileDeclarations: { front: ['rocket'] },
        ...state,
      }),
      factions: [faction({ id: 'p1', teamId: 'team-east' }), faction({ id: 'p2', teamId: 'team-west' })],
      units: {
        infantry: unitDef({ id: 'infantry', attack: 1, defense: 1 }),
        fighter: unitDef({ id: 'fighter', category: 'air', attack: 4, defense: 4 }),
        destroyer: unitDef({ id: 'destroyer', category: 'naval', attack: 5, defense: 4 }),
        'infantry-airborne': unitDef({ id: 'infantry-airborne', category: 'air', attack: 1, defense: 2 }),
        'rocket-system': unitDef({ id: 'rocket-system', category: 'support', attack: 0, defense: 2 }),
        'missile-a': unitDef({ id: 'missile-a', category: 'missile', attack: missileAttack, defense: 0 }),
      },
      economyConfig: TEST_ECONOMY_CONFIG,
      aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
      aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
      aiDifficulty: { presets: {} },
      aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
    };
    TestBed.configureTestingModule({
      providers: [{ provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(data) } }],
    });
    void TestBed.inject(GameCoreStore).initialize();
    tick();
    TestBed.inject(CombatStore).openCombat('front');
    const fixture = TestBed.createComponent(CombatBoardComponent);
    fixture.detectChanges();
    return fixture;
  };
  const element = (fixture: ComponentFixture<unknown>): HTMLElement => fixture.nativeElement as HTMLElement;
  const wait = (fixture: ComponentFixture<unknown>, ms: number): void => {
    tick(ms);
    fixture.detectChanges();
  };
  const clickAction = (fixture: ComponentFixture<unknown>): void => {
    element(fixture).querySelector<HTMLButtonElement>('.wwiii-battle-btn')?.click();
    fixture.detectChanges();
  };
  const hasMissileResult = (fixture: ComponentFixture<unknown>): boolean =>
    element(fixture).querySelector('wwiii-missile-result') !== null;
  /** Selects and fires the missile, then waits until it has landed. */
  const strike = (fixture: ComponentFixture<unknown>): void => {
    clickAction(fixture);
    clickAction(fixture);
    expect(hasMissileResult(fixture)).toBeFalse();
    wait(fixture, MISSILE_FLIGHT_MS + 2000);
    expect(hasMissileResult(fixture)).toBeTrue();
  };
  const isAtSea = (fixture: ComponentFixture<unknown>): boolean =>
    (fixture.debugElement.query(By.directive(BattlefieldComponent)).componentInstance as BattlefieldComponent).naval();
  const finish = (fixture: ComponentFixture<unknown>): void => {
    fixture.destroy();
    discardPeriodicTasks();
  };

  it('hides the dice of a missed missile again after a moment', fakeAsync(() => {
    const fixture = open(0);
    strike(fixture);
    wait(fixture, MISSILE_RESULT_MS);
    expect(hasMissileResult(fixture)).toBeFalse();
    finish(fixture);
  }));

  it('keeps the dice of a hit until its casualty is chosen', fakeAsync(() => {
    const fixture = open(6);
    strike(fixture);
    wait(fixture, MISSILE_RESULT_MS * 2);
    expect(hasMissileResult(fixture)).toBeTrue();

    element(fixture).querySelector<HTMLButtonElement>('[data-slot="def-1"] button')?.click();
    fixture.detectChanges();
    expect(hasMissileResult(fixture)).toBeFalse();
    finish(fixture);
  }));

  it('lets an AI defender give up its own unit', fakeAsync(() => {
    const fixture = open(6, undefined, { aiConfig: aiConfig({ aiFactionIds: ['p2'] }) });
    const defenders = (): number =>
      TestBed.inject(GameCoreStore).state()?.units.filter(({ ownerId }) => ownerId === 'p2').length ?? 0;
    strike(fixture);
    expect(element(fixture).querySelector('[data-slot="def-1"] button:not([disabled])')).toBeNull();
    expect(element(fixture).querySelector('.combat-board__prompt')?.textContent).not.toContain('click');

    wait(fixture, AUTOMATIC_MISSILE_CASUALTY_MS);
    expect(defenders()).toBe(1);
    expect(hasMissileResult(fixture)).toBeFalse();
    finish(fixture);
  }));

  it('does not bring an old strike back when the battle is reopened', fakeAsync(() => {
    const fixture = open(0);
    strike(fixture);
    const store = TestBed.inject(CombatStore);
    store.closeCombat();
    fixture.detectChanges();
    store.openCombat('front');
    wait(fixture, 0);
    expect(hasMissileResult(fixture)).toBeFalse();
    finish(fixture);
  }));

  it('fights over open sea when only ships and aircraft are involved', fakeAsync(() => {
    const fixture = open(6, ['fighter', 'fighter', 'destroyer']);
    expect(isAtSea(fixture)).toBeTrue();
    finish(fixture);
  }));

  it('fights on land as soon as one side has troops on foot, dropped by air or not', fakeAsync(() => {
    const fixture = open(6, ['fighter', 'fighter', 'infantry-airborne']);
    expect(isAtSea(fixture)).toBeFalse();
    finish(fixture);
  }));

  it('keeps the ground when the last ground unit falls, also after reopening the battle', fakeAsync(() => {
    const fixture = open(6, ['fighter', 'infantry', 'fighter']);
    strike(fixture);
    element(fixture).querySelector<HTMLButtonElement>('[data-slot="def-1"] button')?.click();
    fixture.detectChanges();
    expect(isAtSea(fixture)).toBeFalse();

    const store = TestBed.inject(CombatStore);
    store.closeCombat();
    fixture.detectChanges();
    store.openCombat('front');
    fixture.detectChanges();
    expect(isAtSea(fixture)).toBeFalse();
    finish(fixture);
  }));

  it('chooses the ground anew for the next battle in the same region', fakeAsync(() => {
    const fixture = open(6, ['fighter', 'fighter']);
    expect(isAtSea(fixture)).toBeTrue();
    const store = TestBed.inject(CombatStore);
    store.closeCombat();
    fixture.detectChanges();
    const reinforcement = unitInstance({ id: 'late', unitId: 'infantry', ownerId: 'p2', regionId: 'front' });
    TestBed.inject(GameCoreStore).dispatch({
      type: 'REINFORCE',
      execute: (state) => ({ state: { ...state, units: [...state.units, reinforcement] }, events: [] }),
    });
    store.openCombat('front');
    fixture.detectChanges();
    expect(isAtSea(fixture)).toBeFalse();
    finish(fixture);
  }));
});
