import { TestBed } from '@angular/core/testing';
import { faction, player, region, TEST_ECONOMY_CONFIG, testState } from '../../engine/test-fixtures';
import { DataLoaderService } from '../../services/data-loader.service';
import { CombatStore } from '../combat/combat.store';
import { GameCoreStore } from '../core/game-core.store';
import { VictoryStore } from './victory.store';

describe('VictoryStore', () => {
  async function setup(stars: number): Promise<InstanceType<typeof VictoryStore>> {
    spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);
    const regions = Object.fromEntries(
      Array.from({ length: stars }, (_, index) => [
        `r${index}`,
        region({ id: `r${index}`, ownerId: 'p1', isVictoryStar: true }),
      ]),
    );
    const data = {
      gameState: testState({ players: [player({ id: 'p1' }), player({ id: 'p2' })], regions }),
      factions: [faction({ id: 'p1', teamId: 'west' }), faction({ id: 'p2', teamId: 'west' })],
      units: {},
      economyConfig: TEST_ECONOMY_CONFIG,
    };
    TestBed.configureTestingModule({
      providers: [{ provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(data) } }],
    });
    await TestBed.inject(GameCoreStore).initialize();
    return TestBed.inject(VictoryStore);
  }

  it('shows nothing while the war goes on', async () => {
    const store = await setup(TEST_ECONOMY_CONFIG.soloVictoryStarCount - 1);
    expect(store.isTouring()).toBeFalse();
    expect(store.isSummaryVisible()).toBeFalse();
  });

  it('flies the tour once the deciding battle is closed, and shows the summary after it', async () => {
    const store = await setup(TEST_ECONOMY_CONFIG.soloVictoryStarCount);
    const combatStore = TestBed.inject(CombatStore);
    combatStore.openCombat('r0');
    expect(store.isTouring()).toBeFalse();
    combatStore.closeCombat();
    expect(store.isTouring()).toBeTrue();
    expect(store.winnerIds()).toEqual(['p1']);
    store.finishTour();
    expect(store.isTouring()).toBeFalse();
    expect(store.isSummaryVisible()).toBeTrue();
  });

  it('celebrates the whole alliance', async () => {
    const store = await setup(TEST_ECONOMY_CONFIG.teamVictoryStarCount);
    expect(store.winnerIds()).toEqual(['p1', 'p2']);
    expect(store.winnerLabel()).toBe('p1 + p2');
  });
});
