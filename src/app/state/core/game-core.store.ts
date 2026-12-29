import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { GameEngine } from '../../engine/game-engine';
import { RulesEngine } from '../../engine/rules-engine';
import { updateWarRecord } from '../../engine/war-record';
import { getOwnerFlagPath } from '../../core/utils/owner-flag.util';
import { fitsGameData } from '../../core/utils/save-game-validation.util';
import { Command } from '../../interfaces/command';
import { GameEngineEvent } from '../../interfaces/game-events';
import { GameState } from '../../models/game-state.model';
import { Region } from '../../models/region.model';
import { SeaZone } from '../../models/sea-zone.model';
import { Faction } from '../../models/faction.model';
import { UnitDefinition } from '../../models/unit.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { PlayerState } from '../../models/player.model';
import { EconomyConfig } from '../../models/economy-config.model';
import { VictoryStatus } from '../../models/victory-status.model';
import { AdvancePhaseCommand } from '../../engine/commands/advance-phase.command';
import { ContinueToTeamVictoryCommand } from '../../engine/commands/continue-to-team-victory.command';
import { EndTurnCommand } from '../../engine/commands/end-turn.command';
import { ForceEndTurnCommand } from '../../engine/commands/force-end-turn.command';
import { GrantFreeTreasuryCommand } from '../../engine/commands/grant-free-treasury.command';
import { DataLoaderService, InitialGameData } from '../../services/data-loader.service';
import { SaveGameService } from '../../services/save-game.service';
import { SoloSetupStore } from '../solo-setup/solo-setup.store';
import { clearsAllRejectionBanners } from '../shared/rejection-event-routing';
import { REBEL_OWNER_ID } from '../../core/constants/synthetic-owner-ids.constants';

interface CapitalLostNotice {
  readonly id: number;
  readonly playerId: string;
  readonly playerName: string;
  readonly regionId: string;
  readonly regionName: string;
  readonly color: string;
}

/**
 * Where things sit on the map, how sea zones and straits connect and who owned what at the start is static data that
 * a save merely carries along, so a loaded game takes it from the current JSON:
 * otherwise a correction would never reach games already in progress.
 */
function withCurrentMapLayout(saved: GameState, current: GameState): GameState {
  const regions = Object.fromEntries(
    Object.entries(saved.regions).map(([id, region]) => {
      const layout = current.regions[id];
      return [id, layout ? { ...region, position: layout.position, iconAnchor: layout.iconAnchor, homeOwnerId: layout.homeOwnerId } : region];
    }),
  );
  return { ...saved, regions, straits: current.straits, seaZones: { ...saved.seaZones, ...current.seaZones } };
}

/** Shared by initialize() and loadGame() — both need a factionId -> Faction lookup built from freshly-loaded static data. */
function buildFactionMap(factions: readonly Faction[]): Record<string, Faction> {
  const factionMap: Record<string, Faction> = {};
  for (const faction of factions) {
    factionMap[faction.id] = faction;
  }
  return factionMap;
}

interface GameCoreSlice {
  readonly state: GameState | null;
  readonly loadError: string | null;
  readonly factions: Readonly<Record<string, Faction>>;
  readonly units: Readonly<Record<string, UnitDefinition>>;
  readonly economyConfig: EconomyConfig | null;
  readonly phaseAdvanceRejectionReason: string | null;
  /** Latest rejection shown as a toast; `id` increments so an identical repeated rejection still re-triggers it. */
  readonly rejectionNotice: { readonly id: number; readonly reason: string } | null;
  readonly capitalLostNotices: readonly CapitalLostNotice[];
}

const initialState: GameCoreSlice = {
  state: null,
  loadError: null,
  factions: {},
  units: {},
  economyConfig: null,
  phaseAdvanceRejectionReason: null,
  rejectionNotice: null,
  capitalLostNotices: [],
};

/** Shared by every computed/method below — pure, stateless query classes (CODING_STANDARTS.txt §5), safe to share across the whole store's lifetime. */
const rules = new RulesEngine();
const engine = new GameEngine();

/**
 * The authoritative GameState + the turn-cycle primitives every other
 * feature store depends on (PROJECT_STRUCTURE.md §2, CODING_STANDARTS.txt
 * §11: "UI -> Command -> Engine -> State Update -> UI refresh"). Replaces
 * `state/game.state.ts`'s `GameStateSignal` plus the shared/derived slice of
 * the old monolithic `GameStore`.
 *
 * `dispatch()` is the one place `GameEngine.execute()` is called and the
 * core `GameState` is patched — every other feature store's action methods
 * call `this.gameCoreStore.dispatch(command)` and react to the *returned*
 * events for their own concern (see state/shared/rejection-event-routing.ts
 * for the shared "clear stale rejection banners" convention). Components
 * never call `dispatch` directly — only via a feature store's named verb
 * method, exactly as they only ever called a named `GameStore` method
 * before this split.
 */
export const GameCoreStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => ({
    regions: computed<Readonly<Record<string, Region>>>(() => store.state()?.regions ?? {}),
    seaZones: computed<Readonly<Record<string, SeaZone>>>(() => store.state()?.seaZones ?? {}),
    isLoaded: computed(() => store.state() !== null),
    activePlayer: computed<PlayerState | null>(() => {
      const state = store.state();
      if (!state) {
        return null;
      }
      return state.players.find((player) => player.id === state.activePlayerId) ?? null;
    }),
    unitsByRegion: computed<Readonly<Record<string, readonly UnitInstance[]>>>(() => {
      const state = store.state();
      if (!state) {
        return {};
      }
      const map: Record<string, UnitInstance[]> = {};
      for (const unit of state.units) {
        (map[unit.regionId] ??= []).push(unit);
      }
      return map;
    }),
    /** Live-derived win check (PROJECT_RULES.txt section 2) — see RulesEngine.getVictoryStatus. */
    victoryStatus: computed<VictoryStatus | null>(() => {
      const state = store.state();
      const economyConfig = store.economyConfig();
      return state && economyConfig ? rules.getVictoryStatus(state, economyConfig, store.factions()) : null;
    }),
    /** Maps each region to its current owner's flag image path (or the neutral flag), for WorldMapComponent to draw over the map background. */
    regionFlagPaths: computed<Readonly<Record<string, string>>>(() => {
      const state = store.state();
      if (!state) {
        return {};
      }
      const paths: Record<string, string> = {};
      for (const region of Object.values(state.regions)) {
        paths[region.id] = getOwnerFlagPath(region.ownerId);
      }
      return paths;
    }),
    capitalLostNotice: computed<CapitalLostNotice | null>(() => store.capitalLostNotices()[0] ?? null),
  })),
  withComputed((store) => ({
    /** Read-only preview of the active player's income (CODING_STANDARDS.md section 3) — purely informational, income is credited automatically (see EndTurnCommand). */
    projectedIncome: computed(() => {
      const state = store.state();
      const player = store.activePlayer();
      if (!state || !player) {
        return 0;
      }
      return rules.calculateIncome(state, player.id);
    }),
    /** Deployed units belonging to the active player, for the Movement panel. */
    activePlayerUnits: computed<readonly UnitInstance[]>(() => {
      const state = store.state();
      const player = store.activePlayer();
      if (!state || !player) {
        return [];
      }
      return state.units.filter((unit) => unit.ownerId === player.id);
    }),
  })),
  withMethods((store) => ({
    /**
     * Runs `command` through the Game Engine, patches the core `GameState`,
     * and returns the resulting events synchronously so the calling store
     * can react to whichever ones it owns. Store-internal API — see this
     * store's class doc comment.
     */
    dispatch(command: Command): readonly GameEngineEvent[] {
      const currentState = store.state();
      if (!currentState) {
        return [];
      }
      const result = engine.execute(currentState, command);
      const warRecord = updateWarRecord(
        { before: currentState, after: result.state, events: result.events },
        store.units(),
        store.factions(),
        rules,
      );
      patchState(store, { state: warRecord === result.state.warRecord ? result.state : { ...result.state, warRecord } });
      for (const event of result.events) {
        if (
          event.type === 'RegionCaptured' &&
          event.playerId === REBEL_OWNER_ID &&
          event.previousOwnerId !== null
        ) {
          const player = result.state.players.find((candidate) => candidate.id === event.previousOwnerId);
          const faction = player ? store.factions()[player.factionId] : undefined;
          if (player && faction?.capitalRegionId === event.regionId) {
            const previousId = store.capitalLostNotices().at(-1)?.id ?? 0;
            patchState(store, {
              capitalLostNotices: [
                ...store.capitalLostNotices(),
                {
                  id: previousId + 1,
                  playerId: event.previousOwnerId,
                  playerName: player.displayName,
                  regionId: event.regionId,
                  regionName: result.state.regions[event.regionId]?.name ?? event.regionId,
                  color: faction.color,
                },
              ],
            });
          }
        }
        if (
          event.type === 'PurchaseRejected' ||
          event.type === 'MovementRejected' ||
          event.type === 'PublicSpendingRejected' ||
          event.type === 'CyberAttackRejected' ||
          event.type === 'CombatRejected' ||
          event.type === 'PhaseAdvanceRejected'
        ) {
          const previousId = store.rejectionNotice()?.id ?? 0;
          patchState(store, { rejectionNotice: { id: previousId + 1, reason: event.reason } });
        }
        if (event.type === 'PhaseAdvanceRejected') {
          patchState(store, { phaseAdvanceRejectionReason: event.reason });
        } else if (clearsAllRejectionBanners(event)) {
          patchState(store, { phaseAdvanceRejectionReason: null });
        }
      }
      return result.events;
    },
  })),
  withMethods((store) => {
    const dataLoader = inject(DataLoaderService);
    const soloSetup = inject(SoloSetupStore);
    const saveGameService = inject(SaveGameService);
    return {
      /** Whether this unit actually fights in combat (embarked land/support cargo rides along but never rolls dice — see RulesEngine.isCombatParticipant). */
      isCombatParticipant(unit: UnitInstance): boolean {
        return rules.isCombatParticipant(unit, store.units());
      },
      /** Whether two players are hostile to each other (different teams, PROJECT_RULES.md section 2) rather than teammates. */
      isHostileTo(playerIdA: string, playerIdB: string): boolean {
        const state = store.state();
        if (!state) {
          return false;
        }
        return rules.isHostileTo(state, playerIdA, playerIdB, store.factions());
      },
      /** Raises a rejection toast for a failure detected before any command runs (e.g. an illegal drag-and-drop). */
      notifyRejection(reason: string): void {
        const previousId = store.rejectionNotice()?.id ?? 0;
        patchState(store, { rejectionNotice: { id: previousId + 1, reason } });
      },
      dismissCapitalLostNotice(): void {
        patchState(store, { capitalLostNotices: store.capitalLostNotices().slice(1) });
      },
      advancePhase(playerId: string): readonly GameEngineEvent[] {
        return store.dispatch(new AdvancePhaseCommand(playerId, store.units(), store.factions(), rules));
      },
      endTurn(playerId: string): readonly GameEngineEvent[] {
        const economyConfig = store.economyConfig();
        if (!economyConfig) {
          return [];
        }
        return store.dispatch(new EndTurnCommand(playerId, economyConfig, store.factions(), store.units(), rules));
      },
      /** Safety net for an AI turn that can no longer progress — see ForceEndTurnCommand. */
      forceEndTurn(playerId: string): readonly GameEngineEvent[] {
        const economyConfig = store.economyConfig();
        if (!economyConfig) {
          return [];
        }
        return store.dispatch(new ForceEndTurnCommand(playerId, economyConfig, store.factions(), store.units(), rules));
      },
      /** Plays on past a solo win — from then on only a team victory ends the game. */
      continueToTeamVictory(): void {
        const economyConfig = store.economyConfig();
        if (economyConfig) {
          store.dispatch(new ContinueToTeamVictoryCommand(economyConfig, store.factions(), rules));
        }
      },
      /** Victory stars held jointly by the team `playerId` belongs to. */
      teamStarCount(playerId: string): number {
        const state = store.state();
        const factionId = state?.players.find((player) => player.id === playerId)?.factionId;
        const teamId = store.factions()[factionId ?? '']?.teamId;
        return state && teamId ? rules.getTeamVictoryStarCount(state, teamId, store.factions()) : 0;
      },
      /**
       * Loads all static game data + builds the very first GameState (via
       * DataLoaderService),
       * applies Solo Command Mode's one-time difficulty starting-treasury
       * adjustment (e.g. Easy's -5) for each AI-controlled player, and
       * returns the full load result so the caller (GameScreenComponent) can
       * hand the Solo Command Mode-only static data to AiStore — this store only
       * keeps the core slice (state/factions/units/economyConfig) for
       * itself. Returns null on failure (loadError is set either way).
       */
      async initialize(): Promise<InitialGameData | null> {
        try {
          const data = await dataLoader.loadInitialGameData(soloSetup.selection());

          const factionMap = buildFactionMap(data.factions);

          patchState(store, {
            state: data.gameState,
            factions: factionMap,
            units: data.units,
            economyConfig: data.economyConfig,
            loadError: null,
            phaseAdvanceRejectionReason: null,
            capitalLostNotices: [],
          });

          if (data.gameState.aiConfig) {
            const preset = data.aiDifficulty.presets[data.gameState.aiConfig.difficulty];
            if (preset && preset.startingTreasuryDelta !== 0) {
              for (const player of data.gameState.players) {
                if (rules.isAiControlled(data.gameState, player.id, factionMap)) {
                  store.dispatch(
                    new GrantFreeTreasuryCommand(
                      player.id,
                      preset.startingTreasuryDelta,
                      `Difficulty: ${data.gameState.aiConfig.difficulty}`,
                      rules,
                    ),
                  );
                }
              }
            }
          }

          return data;
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to load game data';
          patchState(store, { loadError: message });
          return null;
        }
      },
      /**
       * Restores a previously saved GameState (PROJECT_RULES.txt section 40)
       * in place of building a fresh one. Static data (factions, unit
       * definitions, economy config, Solo Command Mode tables) is always
       * reloaded from JSON rather than saved — only actual gameplay state is
       * persisted (CODING_STANDARTS.txt section 12). Mirrors initialize()'s
       * direct `state` patch; loading isn't a gameplay action, so it never
       * goes through the Game Engine.
       */
      async loadGame(savedState: GameState): Promise<InitialGameData | null> {
        try {
          const data = await dataLoader.loadInitialGameData();
          if (!fitsGameData(savedState, data)) {
            throw new Error('This save does not match the current version of the game.');
          }

          patchState(store, {
            state: withCurrentMapLayout(savedState, data.gameState),
            factions: buildFactionMap(data.factions),
            units: data.units,
            economyConfig: data.economyConfig,
            loadError: null,
            phaseAdvanceRejectionReason: null,
            capitalLostNotices: [],
          });

          return data;
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to load saved game';
          patchState(store, { loadError: message });
          return null;
        }
      },
      /** Quick-saves the current GameState to localStorage. Returns false when it could not be stored, or before the game has loaded. */
      saveGame(): boolean {
        const state = store.state();
        if (!state) {
          return false;
        }
        return saveGameService.saveToLocalStorage(state);
      },
      /** Downloads the current GameState as a JSON file. No-op (returns false) before the game has loaded. */
      exportSave(): boolean {
        const state = store.state();
        if (!state) {
          return false;
        }
        saveGameService.exportToFile(state);
        return true;
      },
    };
  }),
);
