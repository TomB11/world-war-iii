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

interface SoloSetupSlice {
  readonly humanTeamId: string | null;
  readonly humanFactionIds: readonly string[];
  readonly selection: SoloSelection | null;
}

const initialState: SoloSetupSlice = {
  humanTeamId: null,
  humanFactionIds: [],
  selection: null,
};

/**
 * Bridges the choose-side -> solo-setup screens' picks into
 * GameCoreStore.initialize(), read exactly once at game bootstrap.
 * `selection` stays null for today's full hotseat play (no AI) — set only
 * once the player finishes both screens, never mutated once the game has
 * started. This is the one legitimate exception to "components only ever
 * inject GameStore" (PROJECT_STRUCTURE.md §2): ChooseSideComponent and
 * SoloSetupComponent run before GameCoreStore even exists, so they talk to
 * this small standalone store directly.
 */
export const SoloSetupStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store) => ({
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
