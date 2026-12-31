import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { RulesEngine } from '../../engine/rules-engine';
import { HackCommand } from '../../engine/commands/hack.command';
import { PoliticalInfluenceCommand } from '../../engine/commands/political-influence.command';
import { UpgradeHackLevelCommand } from '../../engine/commands/upgrade-hack-level.command';
import { Command } from '../../interfaces/command';
import { CyberRoll } from '../../interfaces/cyber-roll';
import { AiFreeCyberAttackResolvedEvent, GameEngineEvent, HackResolvedEvent } from '../../interfaces/game-events';
import { winningRolls } from '../../core/utils/winning-rolls.util';
import { GameCoreStore } from '../core/game-core.store';
import { MapUiStore } from '../map/map-ui.store';
import { clearsAllRejectionBanners } from '../shared/rejection-event-routing';

interface CyberAttackSlice {
  readonly cyberAttackRejectionReason: string | null;
  readonly cyberAttackResultMessage: string | null;
  readonly cyberAttackResultTone: 'info' | 'warning';
  /** The die of the latest Hack or Political Influence this phase. */
  readonly cyberRoll: CyberRoll | null;
  /** That die is still tumbling on screen, so its result must not be given away yet. */
  readonly isCyberDieTumbling: boolean;
}

const initialState: CyberAttackSlice = {
  cyberAttackRejectionReason: null,
  cyberAttackResultMessage: null,
  cyberAttackResultTone: 'info',
  cyberRoll: null,
  isCyberDieTumbling: false,
};

const rules = new RulesEngine();

/**
 * Human-facing Cyber Attack Phase actions (PROJECT_RULES.md section 6):
 * Hacking, Political Influence, and Hack Level upgrades. Replaces the cyber
 * attack slice of the old monolithic `GameStore`.
 */
export const CyberAttackStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store) => {
    const gameCoreStore = inject(GameCoreStore);
    const mapUiStore = inject(MapUiStore);

    /**
     * Runs `command` through GameCoreStore.dispatch() and forwards the
     * resulting events to MapUiStore (HackResolved/PoliticalInfluenceResolved
     * both queue a glitch map effect, and this store's dispatches bypass
     * GameStore's bridge entirely) before reacting to whatever this store
     * itself owns.
     */
    function dispatchAndHandle(command: Command): void {
      mapUiStore.clearPendingAction();
      const events = gameCoreStore.dispatch(command);
      mapUiStore.reactToEvents(events);
      handleEvents(events);
    }

    /** "rolled 4, needed 1–3": what the die showed and what would have been enough. */
    function describeRoll(roll: number, highestWinning: number | undefined): string {
      return highestWinning === undefined ? `rolled ${roll}` : `rolled ${roll}, needed ${winningRolls(highestWinning)}`;
    }

    let rollCount = 0;

    function showRoll(playerId: string, action: string, roll: number, highestWinning: number | undefined, succeeded: boolean, outcome: string): void {
      const cyberRoll: CyberRoll = {
        id: ++rollCount,
        playerId,
        title: `${playerName(playerId)} ${action}`,
        roll,
        needed: highestWinning === undefined ? null : winningRolls(highestWinning),
        succeeded,
        outcome,
      };
      patchState(store, { cyberRoll, isCyberDieTumbling: true });
    }

    function showHackRoll(event: HackResolvedEvent | AiFreeCyberAttackResolvedEvent): void {
      const outcome = event.succeeded ? `Stole ${event.moneyStolen} money.` : 'Nothing was stolen.';
      showRoll(event.playerId, `hacks ${playerName(event.targetPlayerId)}`, event.attackRoll, hackLevelOf(event.playerId), event.succeeded, outcome);
    }

    /** A hack succeeds on this roll or less. */
    function hackLevelOf(playerId: string): number | undefined {
      return gameCoreStore.state()?.players.find(({ id }) => id === playerId)?.hackLevel;
    }

    function playerName(playerId: string): string {
      return gameCoreStore.state()?.players.find(({ id }) => id === playerId)?.displayName ?? playerId;
    }

    function handleEvents(events: readonly GameEngineEvent[]): void {
      for (const event of events) {
        switch (event.type) {
          case 'CyberAttackRejected':
            patchState(store, { cyberAttackRejectionReason: event.reason });
            break;
          case 'HackResolved': {
            const roll = describeRoll(event.attackRoll, hackLevelOf(event.playerId));
            patchState(store, {
              cyberAttackRejectionReason: null,
              cyberAttackResultTone: 'info',
              cyberAttackResultMessage: event.succeeded
                ? `Hack succeeded (${roll}) — stole ${event.moneyStolen} money.`
                : `Hack failed (${roll}).`,
            });
            showHackRoll(event);
            break;
          }
          case 'AiFreeCyberAttackResolved':
            showHackRoll(event);
            break;
          case 'PoliticalInfluenceResolved': {
            const roll = describeRoll(event.roll, gameCoreStore.economyConfig()?.politicalInfluenceThreshold);
            patchState(store, {
              cyberAttackRejectionReason: null,
              cyberAttackResultTone: event.succeeded ? 'info' : 'warning',
              cyberAttackResultMessage: !event.succeeded
                ? `Political Influence failed (${roll}).`
                : event.capturedRegion
                  ? `Political Influence succeeded (${roll}) — region captured!`
                  : `Political Influence succeeded (${roll}) — token placed.`,
            });
            showRoll(
              event.playerId,
              `seeks influence in ${gameCoreStore.regions()[event.regionId]?.name ?? event.regionId}`,
              event.roll,
              gameCoreStore.economyConfig()?.politicalInfluenceThreshold,
              event.succeeded,
              !event.succeeded ? 'No token was placed.' : event.capturedRegion ? 'The region is captured!' : 'A token is placed.',
            );
            break;
          }
          case 'HackLevelUpgraded':
            patchState(store, {
              cyberAttackRejectionReason: null,
              cyberAttackResultTone: 'info',
              cyberAttackResultMessage: `Hack Level upgraded to ${event.hackLevel}.`,
              cyberRoll: null,
              isCyberDieTumbling: false,
            });
            break;
          case 'PhaseAdvanced':
          case 'TurnEnded':
            patchState(store, {
              cyberAttackRejectionReason: null,
              cyberAttackResultMessage: null,
              cyberRoll: null,
              isCyberDieTumbling: false,
            });
            break;
          default:
            if (clearsAllRejectionBanners(event)) {
              patchState(store, { cyberAttackRejectionReason: null });
            }
        }
      }
    }

    function runHack(playerId: string, targetPlayerId: string): void {
      const economyConfig = gameCoreStore.economyConfig();
      if (!economyConfig) {
        return;
      }
      dispatchAndHandle(new HackCommand(playerId, targetPlayerId, economyConfig, gameCoreStore.factions(), rules));
    }

    function runPoliticalInfluence(playerId: string, targetRegionId: string): void {
      const economyConfig = gameCoreStore.economyConfig();
      if (!economyConfig) {
        return;
      }
      dispatchAndHandle(new PoliticalInfluenceCommand(playerId, targetRegionId, economyConfig, rules));
    }

    return {
      /** For a new or loaded game: forgets everything about the previous one. */
      reset(): void {
        patchState(store, initialState);
      },
      /** The die on screen came to rest: its result may be shown everywhere. */
      settleCyberDie(): void {
        patchState(store, { isCyberDieTumbling: false });
      },
      /**
       * Arms a click-to-hack: the map highlights the capital of every hostile,
       * non-eliminated faction, and the next canvas click on one commits the
       * Hack against its owner (see resolvePendingActionAt). Arming again
       * while already armed for a hack cancels it.
       */
      armHack(playerId: string): void {
        if (mapUiStore.pendingAction()?.kind === 'hack') {
          mapUiStore.clearPendingAction();
          return;
        }
        const state = gameCoreStore.state();
        const factions = gameCoreStore.factions();
        const destinations = (state?.players ?? [])
          .filter((target) => target.id !== playerId && !target.isEliminated && gameCoreStore.isHostileTo(target.id, playerId))
          .map((target) => factions[target.factionId]?.capitalRegionId)
          .filter((regionId): regionId is string => !!regionId);
        mapUiStore.armPendingAction({ kind: 'hack', subjectId: playerId, destinations });
      },
      /** Arms a click-to-influence: same flow as armHack, highlighting every neutral region. */
      armInfluence(playerId: string): void {
        if (mapUiStore.pendingAction()?.kind === 'influence') {
          mapUiStore.clearPendingAction();
          return;
        }
        const destinations = Object.values(gameCoreStore.regions())
          .filter((region) => region.ownerId === null)
          .map((region) => region.id);
        mapUiStore.armPendingAction({ kind: 'influence', subjectId: playerId, destinations });
      },
      /**
       * Resolves an armed hack/influence against a clicked region id (or null).
       * A click outside the highlighted regions just cancels quietly. Returns
       * whether a cyber action was armed, so WorldMapComponent knows to skip
       * its normal click handling.
       */
      resolvePendingActionAt(targetId: string | null): boolean {
        const action = mapUiStore.pendingAction();
        if (!action || (action.kind !== 'hack' && action.kind !== 'influence')) {
          return false;
        }
        mapUiStore.clearPendingAction();
        if (!targetId || !action.destinations.includes(targetId)) {
          return true;
        }
        const state = gameCoreStore.state();
        if (action.kind === 'influence') {
          runPoliticalInfluence(action.subjectId, targetId);
          return true;
        }
        const factions = gameCoreStore.factions();
        const target = state?.players.find((candidate) => factions[candidate.factionId]?.capitalRegionId === targetId);
        if (target) {
          runHack(action.subjectId, target.id);
        }
        return true;
      },
      /** Hacking (PROJECT_RULES.md section 6): attempt to steal treasury from another player during the Cyber Attack Phase. */
      hack(playerId: string, targetPlayerId: string): void {
        runHack(playerId, targetPlayerId);
      },
      /** Political Influence (PROJECT_RULES.md section 6): attempt to place an influence token on a neutral region. */
      politicalInfluence(playerId: string, targetRegionId: string): void {
        runPoliticalInfluence(playerId, targetRegionId);
      },
      /** Upgrade Hack Level (PROJECT_RULES.md section 6): also a Cyber Attack Phase action, shares the once-per-turn slot. */
      upgradeHackLevel(playerId: string): void {
        const economyConfig = gameCoreStore.economyConfig();
        if (!economyConfig) {
          return;
        }
        dispatchAndHandle(new UpgradeHackLevelCommand(playerId, economyConfig, rules));
      },
      /**
       * Reacts to events fired by another store's dispatch that should clear
       * a stale banner here too. Called by GameStore's bridge alongside its
       * own remaining applyEvents switch.
       */
      reactToEvents(events: readonly GameEngineEvent[]): void {
        handleEvents(events);
      },
    };
  }),
);
