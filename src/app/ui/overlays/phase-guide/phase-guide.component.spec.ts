import { ComponentFixture, TestBed } from '@angular/core/testing';
import { faction, player, region, testState, TEST_ECONOMY_CONFIG } from '../../../engine/test-fixtures';
import { DataLoaderService, InitialGameData } from '../../../services/data-loader.service';
import { AiStore } from '../../../state/ai/ai.store';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { PhaseGuideStore } from '../../../state/phase-guide/phase-guide.store';
import { PhaseGuideComponent } from './phase-guide.component';

describe('PhaseGuideComponent', () => {
  async function setup(activePlayerId: string): Promise<ComponentFixture<PhaseGuideComponent>> {
    const data = {
      gameState: testState({
        phase: 'buyUnits',
        activePlayerId,
        players: [player({ id: 'ai' }), player({ id: 'human' })],
        regions: { home: region({ id: 'home', ownerId: 'human' }) },
        aiConfig: { doctrine: 'aggressor', difficulty: 'normal', aiFactionIds: ['ai'], threatLevel: 0, totalWarActive: false },
      }),
      factions: ['ai', 'human'].map((id) => faction({ id, teamId: `team-${id}` })),
      units: {},
      economyConfig: TEST_ECONOMY_CONFIG,
    } as unknown as InitialGameData;
    TestBed.configureTestingModule({
      providers: [{ provide: DataLoaderService, useValue: { loadInitialGameData: () => Promise.resolve(data) } }],
    });
    await TestBed.inject(GameCoreStore).initialize();
    TestBed.inject(PhaseGuideStore).setAutoShow(true);
    return TestBed.createComponent(PhaseGuideComponent);
  }

  const isShown = (fixture: ComponentFixture<PhaseGuideComponent>): boolean =>
    (fixture.nativeElement as HTMLElement).querySelector('[role=dialog]') !== null;

  it('never opens on an AI turn, not even when asked to', async () => {
    const fixture = await setup('ai');
    fixture.detectChanges();
    expect(isShown(fixture)).toBe(false);

    TestBed.inject(PhaseGuideStore).open();
    fixture.detectChanges();
    expect(isShown(fixture)).toBe(false);
  });

  it('opens on a human turn once the summary of the AI turns is closed', async () => {
    const fixture = await setup('human');
    const aiStore = TestBed.inject(AiStore);
    aiStore.narrateAiAction('ai', { kind: 'purchase', message: 'Bought something.' });
    aiStore.finishAiTurnLog();
    fixture.detectChanges();
    expect(isShown(fixture)).toBe(false);

    aiStore.dismissAiTurnSummary();
    fixture.detectChanges();
    expect(isShown(fixture)).toBe(true);
  });
});
