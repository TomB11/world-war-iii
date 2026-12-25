import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { CombatStore } from '../../../state/combat/combat.store';
import { PhaseGuideStore } from '../../../state/phase-guide/phase-guide.store';
import { GamePhase } from '../../../models/game-state.model';
import { TURN_PHASE_ORDER } from '../../../core/constants/game.constants';
import { PHASE_GUIDES } from './phase-guide.constants';

/**
 * Full-screen "how to play this phase" overlay (same level as the combat
 * board / victory banner so it covers every panel). Opens via the "i" button
 * in the game header, or automatically once per phase change unless the
 * player turned that off or a combat/victory overlay is already showing.
 */
@Component({
  selector: 'wwiii-phase-guide',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './phase-guide.component.html',
  styleUrl: './phase-guide.component.scss',
})
export class PhaseGuideComponent {
  private readonly gameCoreStore = inject(GameCoreStore);
  private readonly combatStore = inject(CombatStore);
  protected readonly phaseGuideStore = inject(PhaseGuideStore);
  protected readonly totalPhases = TURN_PHASE_ORDER.length;

  private readonly currentPhase = computed<GamePhase | null>(() => this.gameCoreStore.state()?.phase ?? null);
  protected readonly guide = computed(() => {
    const phase = this.currentPhase();
    return phase ? PHASE_GUIDES[phase] : null;
  });
  /** Picture cards per row on a wide screen, chosen so no row is left half empty. */
  protected readonly columns = computed(() => ((this.guide()?.steps.length ?? 0) % 3 === 0 ? 3 : 4));
  protected readonly phaseNumber = computed(() => {
    const phase = this.currentPhase();
    return phase ? TURN_PHASE_ORDER.indexOf(phase) + 1 : 0;
  });

  constructor() {
    let lastSeenPhase: GamePhase | null = null;
    effect(() => {
      const phase = this.currentPhase();
      const covered = this.combatStore.combatRegionId() !== null || this.gameCoreStore.victoryStatus() !== null;
      if (phase && phase !== lastSeenPhase && !covered) {
        lastSeenPhase = phase;
        if (this.phaseGuideStore.autoShowEnabled()) {
          this.phaseGuideStore.open();
        }
      }
    });
  }

  protected toggleAutoShow(event: Event): void {
    this.phaseGuideStore.setAutoShow((event.target as HTMLInputElement).checked);
  }
}
