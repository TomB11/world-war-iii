import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { RulesEngine } from '../../engine/rules-engine';
import { IncrementThreatCommand } from '../../engine/commands/increment-threat.command';
import { GrantFreeTreasuryCommand } from '../../engine/commands/grant-free-treasury.command';
import { GrantFreeUnitsCommand } from '../../engine/commands/grant-free-units.command';
import { AiFreeCyberAttackCommand } from '../../engine/commands/ai-free-cyber-attack.command';
import { AiSabotageCommand } from '../../engine/commands/ai-sabotage.command';
import { ApplyFreeMissileStrikeCommand } from '../../engine/commands/apply-free-missile-strike.command';
import { Command } from '../../interfaces/command';
import { GameEngineEvent } from '../../interfaces/game-events';
import { InitialGameData } from '../../services/data-loader.service';
import { AiStrategyData } from '../../models/ai-strategy.model';
import { AiThreatTrackData, ThreatThreshold } from '../../models/ai-threat-track.model';
import { AiDifficultyData, AiDifficultyPreset } from '../../models/ai-difficulty.model';
import { AiSabotageEffectsData } from '../../models/ai-sabotage.model';
import { AiActionTarget, AiTurnAction, AiTurnSummaryAction, AiTurnSummaryEntry } from '../../models/ai-turn-summary.model';
import { SYNTHETIC_OWNER_NAMES } from '../../core/constants/synthetic-owner-ids.constants';
import { GameCoreStore } from '../core/game-core.store';
import { MapUiStore } from '../map/map-ui.store';
import { CyberAttackStore } from '../cyber/cyber-attack.store';

type StaticAiData = Pick<
  InitialGameData,
  'aiStrategy' | 'aiThreatTrack' | 'aiDifficulty' | 'aiSabotageEffects'
>;

interface AiSlice {
  readonly aiStrategy: AiStrategyData | null;
  readonly aiThreatTrack: AiThreatTrackData | null;
  readonly aiDifficulty: AiDifficultyData | null;
  readonly aiSabotageEffects: AiSabotageEffectsData | null;
  /** Set whenever IncrementThreatCommand resolves — read immediately after by AiTurnService to know which bonus (if any) to apply. */
  readonly lastThreatCrossedThreshold: ThreatThreshold | null;
  /** Scratch buffer for the AI turn(s) currently in progress — accumulated by narrateAiAction, grouped into aiTurnSummary once AiTurnService.runAiTurns finishes (see beginAiTurnLog/finishAiTurnLog). */
  readonly aiTurnLogEntries: readonly { playerId: string; action: AiTurnAction }[];
  /** The completed, dismissable review of what every AI faction just did — null when there's nothing to show or the player already dismissed it. */
  readonly aiTurnSummary: readonly AiTurnSummaryEntry[] | null;
}

const initialState: AiSlice = {
  aiStrategy: null,
  aiThreatTrack: null,
  aiDifficulty: null,
  aiSabotageEffects: null,
  lastThreatCrossedThreshold: null,
  aiTurnLogEntries: [],
  aiTurnSummary: null,
};

const rules = new RulesEngine();

/**
 * Everything Solo Command Mode-only (PROJECT_RULES.md sections 7-8):
 * static AI tuning data, the scratch signals AiTurnService reads back
 * immediately after each command, the AI-only bonus commands (free treasury/
 * units/cyber attack/missile strike, sabotage), and the dismissable
 * per-faction turn summary. Replaces the Solo Command Mode slice of the old
 * monolithic `GameStore`.
 */
export const AiStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => {
    const gameCoreStore = inject(GameCoreStore);
    const aiDifficultyPreset = computed<AiDifficultyPreset | null>(() => {
      const difficulty = gameCoreStore.state()?.aiConfig?.difficulty;
      return difficulty ? (store.aiDifficulty()?.presets[difficulty] ?? null) : null;
    });
    return {
      /** Whether the active player is AI-controlled (Solo Command Mode) rather than human. */
      isActivePlayerAiControlled: computed(() => {
        const state = gameCoreStore.state();
        const player = gameCoreStore.activePlayer();
        if (!state || !player) {
          return false;
        }
        return rules.isAiControlled(state, player.id, gameCoreStore.factions());
      }),
      /** Solo Command Mode's difficulty preset for the current game (null in hotseat play), for AiTurnService's per-turn bonus and Nightmare's every-Nth-turn free cyber attack. */
      aiDifficultyPreset,
      /** Whether this game uses the AI Threat Track at all (Nightmare only) — gates both its effects and its bar in the header. */
      isThreatTrackEnabled: computed(() => aiDifficultyPreset()?.threatTrackEnabled ?? false),
    };
  }),
  withMethods((store) => {
    const gameCoreStore = inject(GameCoreStore);
    const mapUiStore = inject(MapUiStore);
    const cyberAttackStore = inject(CyberAttackStore);

    /**
     * Runs `command` through GameCoreStore.dispatch() and forwards the
     * resulting events to MapUiStore (AiSabotageResolved/FreeMissileStrikeResolved
     * both queue a map effect) and CyberAttackStore (AiSabotageCommand can
     * reject with the same CyberAttackRejected event a human hack/influence/
     * upgrade attempt would) — this store's dispatches bypass GameStore's
     * bridge entirely — before reacting to whatever this store itself owns.
     */
    function dispatchAndHandle(command: Command): void {
      const events = gameCoreStore.dispatch(command);
      mapUiStore.reactToEvents(events);
      cyberAttackStore.reactToEvents(events);
      handleEvents(events);
    }

    function handleEvents(events: readonly GameEngineEvent[]): void {
      for (const event of events) {
        switch (event.type) {
          case 'ThreatIncreased':
            patchState(store, { lastThreatCrossedThreshold: event.crossedThreshold });
            break;
          default:
            break;
        }
      }
    }

    return {
      /** Stores the Solo Command Mode static tuning data returned by GameCoreStore.initialize() — called once by GameStore.initialize() right after it resolves. */
      setStaticAiData(data: StaticAiData): void {
        patchState(store, {
          aiStrategy: data.aiStrategy,
          aiThreatTrack: data.aiThreatTrack,
          aiDifficulty: data.aiDifficulty,
          aiSabotageEffects: data.aiSabotageEffects,
        });
      },
      /** Solo Command Mode only. Increments the shared AI Threat Track by 1; any newly-crossed threshold is read via lastThreatCrossedThreshold() immediately after. */
      incrementThreat(playerId: string): void {
        const threatTrackData = store.aiThreatTrack();
        if (!threatTrackData) {
          return;
        }
        patchState(store, { lastThreatCrossedThreshold: null });
        dispatchAndHandle(new IncrementThreatCommand(playerId, threatTrackData));
      },
      /** Solo Command Mode only. Credits treasury with no cost (Threat Track bonus / difficulty preset). */
      grantFreeTreasury(playerId: string, amount: number, reason: string): void {
        dispatchAndHandle(new GrantFreeTreasuryCommand(playerId, amount, reason, rules));
      },
      /** Solo Command Mode only. Adds units directly to Reserve with no cost (Threat Track bonus). */
      grantFreeUnits(playerId: string, unitId: string, quantity: number): void {
        dispatchAndHandle(new GrantFreeUnitsCommand(playerId, unitId, quantity, rules));
      },
      /** Solo Command Mode only. A bonus hack outside the normal Cyber Attack cost/slot (Threat Track / Nightmare difficulty). */
      freeCyberAttack(playerId: string, targetPlayerId: string): void {
        const economyConfig = gameCoreStore.economyConfig();
        if (!economyConfig) {
          return;
        }
        dispatchAndHandle(new AiFreeCyberAttackCommand(playerId, targetPlayerId, economyConfig, rules));
      },
      /** Solo Command Mode only. Resolves a Sabotage action against targetPlayerId, using targetRegionId (its richest region) for the "block one region's factory" effect. */
      aiSabotage(playerId: string, targetPlayerId: string, targetRegionId: string): void {
        const economyConfig = gameCoreStore.economyConfig();
        const sabotageEffects = store.aiSabotageEffects();
        if (!economyConfig || !sabotageEffects) {
          return;
        }
        dispatchAndHandle(
          new AiSabotageCommand(
            playerId,
            targetPlayerId,
            targetRegionId,
            economyConfig,
            sabotageEffects,
            gameCoreStore.factions(),
            rules,
          ),
        );
      },
      /** Solo Command Mode only. Threat Track's free missile strike bonus — a stand-alone bombardment of targetRegionId. */
      applyFreeMissileStrike(playerId: string, targetRegionId: string): void {
        dispatchAndHandle(
          new ApplyFreeMissileStrikeCommand(playerId, targetRegionId, gameCoreStore.units(), rules, gameCoreStore.factions()),
        );
      },
      /**
       * Solo Command Mode only: called by AiTurnService to record one AI
       * faction's action into the current turn-log buffer (see
       * beginAiTurnLog/finishAiTurnLog), later shown to the human as a single
       * dismissable review — not as toasts. Recorded directly rather than
       * derived from a GameEngineEvent, since AiTurnService already knows the
       * real outcome of its own dispatches (e.g. which purchases actually
       * succeeded) — re-deriving that from events fired mid-turn would risk
       * narrating an action that was actually rejected.
       */
      narrateAiAction(playerId: string, action: AiTurnAction): void {
        patchState(store, { aiTurnLogEntries: [...store.aiTurnLogEntries(), { playerId, action }] });
      },
      /** Empties the turn-log buffer — called when a game opens and by AiTurnService once a chain of AI turns has been summarised, never mid-chain. */
      beginAiTurnLog(): void {
        patchState(store, { aiTurnLogEntries: [] });
      },
      /**
       * Groups the buffered turn-log entries by faction into the dismissable
       * summary the human reviews (AiStore.aiTurnSummary), preserving the
       * order factions first acted in. Leaves aiTurnSummary untouched if no AI
       * faction narrated anything this chain (nothing worth interrupting the
       * player to review) — called by AiTurnService once every consecutive AI
       * faction in the chain has finished its turn.
       */
      finishAiTurnLog(): void {
        const entries = store.aiTurnLogEntries();
        if (entries.length === 0) {
          return;
        }
        const state = gameCoreStore.state();
        const factions = gameCoreStore.factions();
        const order: string[] = [];
        const byPlayer = new Map<string, AiTurnAction[]>();
        for (const entry of entries) {
          if (!byPlayer.has(entry.playerId)) {
            byPlayer.set(entry.playerId, []);
            order.push(entry.playerId);
          }
          byPlayer.get(entry.playerId)?.push(entry.action);
        }
        const resolveTarget = (ownerId: string): AiActionTarget => {
          const player = state?.players.find((candidate) => candidate.id === ownerId);
          return {
            ownerId,
            name: player?.displayName ?? SYNTHETIC_OWNER_NAMES[ownerId] ?? ownerId,
            color: factions[player?.factionId ?? '']?.color ?? '#8896a8',
          };
        };
        const summary: AiTurnSummaryEntry[] = order.map((playerId) => {
          const player = state?.players.find((candidate) => candidate.id === playerId);
          return {
            playerId,
            playerName: player?.displayName ?? playerId,
            color: factions[player?.factionId ?? '']?.color ?? '#8896a8',
            actions: (byPlayer.get(playerId) ?? []).map(
              (action): AiTurnSummaryAction => ({
                kind: action.kind,
                message: action.message,
                targets: (action.targetOwnerIds ?? []).map(resolveTarget),
                units: action.units ?? [],
              }),
            ),
          };
        });
        patchState(store, { aiTurnSummary: summary });
      },
      /** Dismisses the AI turn summary modal (Solo Command Mode's "Continue" button). */
      dismissAiTurnSummary(): void {
        patchState(store, { aiTurnSummary: null });
      },
    };
  }),
);
