import { TestBed } from '@angular/core/testing';
import { DataLoaderService, InitialGameData } from '../../../services/data-loader.service';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { MapUiStore } from '../../../state/map/map-ui.store';
import { faction, player, region, testState, unitDef, unitInstance, TEST_ECONOMY_CONFIG } from '../../../engine/test-fixtures';
import { RegionInfoPanelComponent } from './region-info-panel.component';

describe('RegionInfoPanelComponent', () => {
  /** The panel of a region where "p1", who is on turn, stands together with one unit of `otherOwnerId`. */
  async function open(otherOwnerId: string): Promise<HTMLElement> {
    const data: InitialGameData = {
      gameState: testState({
        players: ['p1', 'ally', 'enemy'].map((id) => player({ id })),
        regions: { front: region({ id: 'front', ownerId: otherOwnerId }) },
        units: ['p1', otherOwnerId].map((ownerId) =>
          unitInstance({ id: `${ownerId}-1`, unitId: 'infantry', ownerId, regionId: 'front' }),
        ),
      }),
      factions: [
        faction({ id: 'p1', teamId: 'west' }),
        faction({ id: 'ally', teamId: 'west' }),
        faction({ id: 'enemy', teamId: 'east' }),
      ],
      units: { infantry: unitDef({ id: 'infantry' }) },
      economyConfig: TEST_ECONOMY_CONFIG,
      aiStrategy: {} as unknown as InitialGameData['aiStrategy'],
      aiThreatTrack: {} as unknown as InitialGameData['aiThreatTrack'],
      aiDifficulty: { presets: {} },
      aiSabotageEffects: {} as unknown as InitialGameData['aiSabotageEffects'],
    };
    TestBed.configureTestingModule({
      providers: [{ provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(data) } }],
    });
    await TestBed.inject(GameCoreStore).initialize();
    TestBed.inject(MapUiStore).selectRegion('front');
    const fixture = TestBed.createComponent(RegionInfoPanelComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows a battle where an enemy stands', async () => {
    const panel = await open('enemy');
    expect(panel.querySelector('.panel__units-title--combat')).not.toBeNull();
    expect(panel.querySelectorAll('wwiii-unit-card').length).toBe(2);
  });

  it('shows no battle where only a teammate stands', async () => {
    const panel = await open('ally');
    expect(panel.querySelector('.panel__units-title--combat')).toBeNull();
    expect(panel.querySelectorAll('wwiii-unit-card').length).toBe(2);
  });
});
