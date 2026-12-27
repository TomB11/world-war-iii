import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { prefersReducedMotion } from '../../core/utils/reduced-motion.util';
import { AiPlaybackStore } from '../ai-playback/ai-playback.store';
import { CombatStore } from '../combat/combat.store';
import { GameCoreStore } from '../core/game-core.store';

interface VictorySlice {
  /** The victory whose tour was already flown or skipped. */
  readonly touredVictory: string | null;
}

const initialState: VictorySlice = { touredVictory: null };

/**
 * What the player sees once the war is won (GameCoreStore.victoryStatus):
 * first a camera tour over the victor's cities, then the summary. Both wait
 * until the battle or the AI turn that decided the war is over on screen.
 */
export const VictoryStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => {
    const gameCoreStore = inject(GameCoreStore);
    const combatStore = inject(CombatStore);
    const aiPlaybackStore = inject(AiPlaybackStore);
    return {
      /** Null while the war goes on; an alliance's win after a solo one is a new victory. */
      victoryKey: computed<string | null>(() => {
        const status = gameCoreStore.victoryStatus();
        return status && combatStore.combatRegionId() === null && !aiPlaybackStore.isPlaying() ? `${status.type}:${status.winnerId}` : null;
      }),
      winnerIds: computed<readonly string[]>(() => {
        const status = gameCoreStore.victoryStatus();
        const factions = gameCoreStore.factions();
        if (!status) {
          return [];
        }
        return (gameCoreStore.state()?.players ?? [])
          .filter((player) => (status.type === 'solo' ? player.id : factions[player.factionId]?.teamId) === status.winnerId)
          .map((player) => player.id);
      }),
    };
  }),
  withComputed((store) => {
    const gameCoreStore = inject(GameCoreStore);
    const isTouring = computed(
      () => store.victoryKey() !== null && store.victoryKey() !== store.touredVictory() && !prefersReducedMotion(),
    );
    return {
      isTouring,
      isSummaryVisible: computed(() => store.victoryKey() !== null && !isTouring()),
      winnerLabel: computed(() =>
        store
          .winnerIds()
          .map((id) => {
            const player = gameCoreStore.state()?.players.find((candidate) => candidate.id === id);
            return gameCoreStore.factions()[player?.factionId ?? '']?.name ?? id;
          })
          .join(' + '),
      ),
    };
  }),
  withMethods((store) => ({
    /** The camera is back, or the player skipped the tour. */
    finishTour(): void {
      patchState(store, { touredVictory: store.victoryKey() });
    },
    /** For a new or loaded game, whose victory has not been celebrated yet. */
    reset(): void {
      patchState(store, initialState);
    },
  })),
);
