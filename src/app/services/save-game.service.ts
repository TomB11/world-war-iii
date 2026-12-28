import { Injectable, inject } from '@angular/core';
import { fitsGameData, isGameState, isRecord } from '../core/utils/save-game-validation.util';
import { EMPTY_WAR_RECORD } from '../engine/constants/war-record.constants';
import { GameState } from '../models/game-state.model';
import { DataLoaderService } from './data-loader.service';
import { SAVE_GAME_FILE_NAME_PREFIX, SAVE_GAME_LOCAL_STORAGE_KEY, SAVE_GAME_VERSION } from './save-game.constants';

/**
 * Saves from before several launchers could strike one region hold a single
 * launcher id instead of a list, and kept it there after it had fired. A
 * battle that already has a missile result therefore has nobody left to fire.
 */
function missileDeclarationsOf(state: GameState): GameState['missileDeclarations'] {
  const saved: Readonly<Record<string, string | readonly string[]>> = state.missileDeclarations;
  return Object.fromEntries(
    Object.entries(saved).map(([regionId, launchers]) => [
      regionId,
      typeof launchers !== 'string' ? launchers : state.combats[regionId]?.missileResult ? [] : [launchers],
    ]),
  );
}

/** Saves written before a field existed lack it — fill in the empty default so the engine never sees `undefined`. */
function withDefaults(state: GameState): GameState {
  return {
    ...state,
    aiConfig: state.aiConfig ?? null,
    attackRecords: state.attackRecords ?? [],
    tacticalMoveRecords: state.tacticalMoveRecords ?? [],
    missileDeclarations: missileDeclarationsOf(state),
    teamVictoryOnly: state.teamVictoryOnly === true,
    warRecord: state.warRecord ?? EMPTY_WAR_RECORD,
  };
}

function serialize(state: GameState, indent?: number): string {
  return JSON.stringify({ saveVersion: SAVE_GAME_VERSION, ...state }, null, indent);
}

/** Reads what `serialize` wrote, or a save from before saves had a version. Throws an error the player can be shown. */
function parse(text: string): GameState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }
  const { saveVersion, ...state }: Record<string, unknown> = isRecord(parsed) ? parsed : {};
  if (typeof saveVersion === 'number' && saveVersion > SAVE_GAME_VERSION) {
    throw new Error('This save comes from a newer version of the game.');
  }
  if (!isGameState(state)) {
    throw new Error('Selected file is not a valid World War III save, or it is damaged.');
  }
  return withDefaults(state);
}

/**
 * Persists/restores a whole GameState (PROJECT_RULES.txt section 40: "Entire
 * game state must be saved"). GameState is already plain JSON-serializable
 * data (models/game-state.model.ts), so this is a thin wrapper around
 * localStorage and file download/upload — saving/loading isn't a gameplay
 * action, so it never goes through the Game Engine, matching the precedent
 * of GameCoreStore.initialize() patching `state` directly.
 */
@Injectable({ providedIn: 'root' })
export class SaveGameService {
  private readonly dataLoader = inject(DataLoaderService);

  /**
   * One-shot hand-off from a menu screen (Continue / Import) to
   * GameScreenComponent.ngOnInit. Not a Signal — nothing binds to it in a
   * template, it just needs to survive one router navigation.
   */
  private pendingLoad: GameState | null = null;

  setPendingLoad(state: GameState): void {
    this.pendingLoad = state;
  }

  consumePendingLoad(): GameState | null {
    const state = this.pendingLoad;
    this.pendingLoad = null;
    return state;
  }

  /** Returns false when the browser has no room for the save or blocks storage. */
  saveToLocalStorage(state: GameState): boolean {
    try {
      localStorage.setItem(SAVE_GAME_LOCAL_STORAGE_KEY, serialize(state));
      return true;
    } catch {
      return false;
    }
  }

  /** Null when there is no save, or none that can be read. */
  loadFromLocalStorage(): GameState | null {
    try {
      const raw = localStorage.getItem(SAVE_GAME_LOCAL_STORAGE_KEY);
      return raw ? parse(raw) : null;
    } catch {
      return null;
    }
  }

  /** Whether the save can still be played with today's regions, factions and units. Rejects when the game data cannot be loaded. */
  async fitsCurrentGame(state: GameState): Promise<boolean> {
    return fitsGameData(state, await this.dataLoader.loadInitialGameData());
  }

  /** Downloads the save as a JSON file — the "save to a folder" path, for backups or moving a save between machines. */
  exportToFile(state: GameState): void {
    const blob = new Blob([serialize(state, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${SAVE_GAME_FILE_NAME_PREFIX}${state.turnNumber}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  /** Reads a save file completely before anything is replaced; rejects with an error the player can be shown. */
  async importFromFile(file: File): Promise<GameState> {
    const state = parse(await file.text());
    if (!(await this.fitsCurrentGame(state))) {
      throw new Error('This save does not match the current version of the game.');
    }
    return state;
  }
}
