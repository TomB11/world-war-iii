import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { AiDifficulty, AiDoctrine } from '../../models/ai-config.model';

export interface SoloSelection {
  /** Alliance the player selected before choosing individual human-controlled factions. */
  readonly humanTeamId: string;
  /** At least one faction from humanTeamId controlled by the player; every other faction is AI-controlled. */
  readonly humanFactionIds: readonly string[];
  readonly doctrine: AiDoctrine;
  readonly difficulty: AiDifficulty;
}

/** 'hotseat' = full local multiplayer, no AI (GameModeComponent skips solo-setup entirely); 'solo-ai' = the player picks factions then configures AI for the rest. */
export type GameMode = 'hotseat' | 'solo-ai';

interface SoloSetupSlice {
  readonly mode: GameMode | null;
  readonly humanTeamId: string | null;
  readonly humanFactionIds: readonly string[];
  readonly selection: SoloSelection | null;
}

const initialState: SoloSetupSlice = {
  mode: null,
  humanTeamId: null,
  humanFactionIds: [],
  selection: null,
};

/**
 * Bridges the game-mode -> choose-side -> solo-setup screens' picks into
 * GameCoreStore.initialize(), read exactly once at game bootstrap.
 * `selection` stays null for full hotseat play (no AI) — set only once the
 * player finishes every screen of the solo-ai path, never mutated once the
 * game has started. This is the one legitimate exception to "components
 * only ever inject GameStore" (PROJECT_STRUCTURE.md §2): GameModeComponent,
 * ChooseSideComponent and SoloSetupComponent all run before GameCoreStore
 * even exists, so they talk to this small standalone store directly.
 */
export const SoloSetupStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store) => ({
    /** Set by GameModeComponent, the first setup screen; read by ChooseSideComponent to decide whether to skip straight to the game (hotseat) or continue to solo-setup (solo-ai). */
    setMode(mode: GameMode): void {
      patchState(store, { mode });
    },
    /** Set by ChooseSideComponent; read by SoloSetupComponent to assemble the full selection. */
    setHumanFactionSelection(teamId: string, factionIds: readonly string[]): void {
      patchState(store, {
        humanTeamId: teamId,
        humanFactionIds: [...factionIds],
      });
    },
    setSelection(selection: SoloSelection | null): void {
      patchState(store, { selection });
    },
  })),
);
