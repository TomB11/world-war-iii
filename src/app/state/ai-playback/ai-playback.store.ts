import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { AiBeat } from '../../interfaces/ai-beat';
import { MapUiStore } from '../map/map-ui.store';
import { AI_PLAYBACK_SPEED_STORAGE_KEY, AI_PLAYBACK_SPEEDS } from './ai-playback.constants';

interface AiPlaybackSlice {
  /** The map can be seen, so AI turns may be shown on it. */
  readonly isMapReady: boolean;
  readonly isPlaying: boolean;
  /** The AI player whose turn is being shown. */
  readonly playerId: string | null;
  readonly caption: string;
  readonly speed: number;
  /** The player whose remaining moves are not shown any more. */
  readonly skippedPlayerId: string | null;
  readonly isAllSkipped: boolean;
}

function readSpeed(): number {
  try {
    const stored = Number(localStorage.getItem(AI_PLAYBACK_SPEED_STORAGE_KEY));
    return AI_PLAYBACK_SPEEDS.includes(stored) ? stored : 1;
  } catch {
    return 1;
  }
}

/** UI-only state of watching the AI factions' turns on the map; AiTurnService plays them. */
export const AiPlaybackStore = signalStore(
  { providedIn: 'root' },
  withState<AiPlaybackSlice>(() => ({
    isMapReady: false,
    isPlaying: false,
    playerId: null,
    caption: '',
    speed: readSpeed(),
    skippedPlayerId: null,
    isAllSkipped: false,
  })),
  withMethods((store) => {
    const mapUiStore = inject(MapUiStore);

    function isSkipped(playerId: string): boolean {
      return store.isAllSkipped() || store.skippedPlayerId() === playerId;
    }

    return {
      /** Whether this player's moves are being played without showing them. */
      isSkipped,
      setMapReady(isMapReady: boolean): void {
        patchState(store, { isMapReady });
      },
      begin(): void {
        patchState(store, { isPlaying: true, playerId: null, caption: '', skippedPlayerId: null, isAllSkipped: false });
      },
      end(): void {
        patchState(store, { isPlaying: false, playerId: null, caption: '' });
      },
      /** Shows a beat and returns how long to stay on it; 0 when the player skipped it. */
      show(beat: AiBeat): number {
        if (isSkipped(beat.playerId)) {
          return 0;
        }
        patchState(store, { playerId: beat.playerId, caption: beat.caption });
        if (beat.lookAt !== undefined) {
          mapUiStore.showLocation(beat.lookAt);
        }
        return beat.holdMs / store.speed();
      },
      skipPlayer(): void {
        patchState(store, { skippedPlayerId: store.playerId() });
      },
      skipAll(): void {
        patchState(store, { isAllSkipped: true });
      },
      nextSpeed(): void {
        const speed = AI_PLAYBACK_SPEEDS[(AI_PLAYBACK_SPEEDS.indexOf(store.speed()) + 1) % AI_PLAYBACK_SPEEDS.length] ?? 1;
        patchState(store, { speed });
        try {
          localStorage.setItem(AI_PLAYBACK_SPEED_STORAGE_KEY, String(speed));
        } catch {
          // Storage unavailable: the speed just lasts for this session.
        }
      },
    };
  }),
);
