import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { chooseCasualtyUnit } from '../../engine/ai/ai-casualty-choice.util';
import { DEFENDER_CASUALTY_STEPS } from '../../engine/constants/casualty-steps.constants';
import { RulesEngine } from '../../engine/rules-engine';
import { RollCombatCommand } from '../../engine/commands/roll-combat.command';
import { SelectMissileCommand } from '../../engine/commands/select-missile.command';
import { FireMissileCommand } from '../../engine/commands/fire-missile.command';
import { RemoveCasualtyCommand } from '../../engine/commands/remove-casualty.command';
import { Command } from '../../interfaces/command';
import { GameEngineEvent } from '../../interfaces/game-events';
import { MissileOutcome, MissileResult, RegionCombat } from '../../models/region-combat.model';
import { UnitInstance } from '../../models/unit-instance.model';
import { GameCoreStore } from '../core/game-core.store';
import { MapUiStore } from '../map/map-ui.store';
import { STANDALONE_STRIKE_MESSAGES } from './standalone-strike-messages.constants';
import { clearsAllRejectionBanners } from '../shared/rejection-event-routing';

interface CombatSlice {
  readonly combatRegionId: string | null;
  readonly combatRejectionReason: string | null;
  readonly combatOutcomeMessage: string | null;
  readonly combatOutcomeWon: boolean | null;
  /** How the finished battle ended when it was only a missile strike, else null. */
  readonly standaloneStrikeOutcome: MissileOutcome | null;
  /** Dice of that strike's last missile, for the battle report. */
  readonly standaloneMissileResult: MissileResult | null;
  readonly missileStrikeMessage: string | null;
  readonly missileWarningMessage: string | null;
}

const initialState: CombatSlice = {
  combatRegionId: null,
  combatRejectionReason: null,
  combatOutcomeMessage: null,
  combatOutcomeWon: null,
  standaloneStrikeOutcome: null,
  standaloneMissileResult: null,
  missileStrikeMessage: null,
  missileWarningMessage: null,
};

const rules = new RulesEngine();

/**
 * The Attack Phase combat board (PROJECT_RULES.md sections 9-15): which
 * region/sea-zone's battle is currently open, its rejection/outcome
 * messages, and the dice-roll/missile/casualty actions that drive one round
 * at a time. Replaces the combat slice of the old monolithic `GameStore`.
 */
export const CombatStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => {
    const gameCoreStore = inject(GameCoreStore);
    return {
      /**
       * The RegionCombat currently open in the combat board modal, or null
       * if none is open. A battle's first RegionCombat entry isn't written
       * to state until the player's first action there
       * (RollCombatCommand/SelectMissileCommand both lazily materialize it
       * via RulesEngine.createInitialCombat) — but the modal needs to show
       * the correct starting step (missile choice vs. a normal attacker
       * roll) the instant it opens, before any action has been taken. So
       * this falls back to the same createInitialCombat query (a read-only
       * RulesEngine call, safe to use for display) rather than null.
       */
      activeCombat: computed<RegionCombat | null>(() => {
        const state = gameCoreStore.state();
        const regionId = store.combatRegionId();
        const playerId = gameCoreStore.activePlayer()?.id;
        if (!state || !regionId || !playerId) {
          return null;
        }
        return (
          state.combats[regionId] ??
          rules.createInitialCombat(state, regionId, playerId, gameCoreStore.units(), gameCoreStore.factions())
        );
      }),
    };
  }),
  withComputed((store) => {
    const gameCoreStore = inject(GameCoreStore);
    /** The defending units one of which has to go now; empty while no defending casualty is due. */
    const candidates = computed<readonly UnitInstance[]>(() => {
      const state = gameCoreStore.state();
      const combat = store.activeCombat();
      return state && combat && DEFENDER_CASUALTY_STEPS.includes(combat.step)
        ? rules.getDefenders(state, combat.regionId, state.activePlayerId, gameCoreStore.units(), gameCoreStore.factions())
        : [];
    });
    const isCommandedByPerson = ({ ownerId }: UnitInstance): boolean => {
      const state = gameCoreStore.state();
      return state !== null && rules.isHumanControlled(state, ownerId, gameCoreStore.factions());
    };
    /**
     * The cheapest defender goes next, the way the AI picks its losses
     * everywhere, unless a person commands it: then that person chooses.
     */
    const automaticCasualtyId = computed<string | null>(() => {
      const units = candidates();
      if (units.length === 0) {
        return null;
      }
      const cheapestId = chooseCasualtyUnit(units, gameCoreStore.units());
      return units.some((unit) => unit.id === cheapestId && isCommandedByPerson(unit)) ? null : cheapestId;
    });
    return {
      /**
       * The unit the defender gives up next in the open battle when no person
       * commands it (an AI faction, a neutral army or rebels). Null while no
       * defending casualty is due, or when a human defender has to choose it.
       */
      automaticCasualtyId,
      /** The units a human defender may choose from right now: only those a person commands. */
      selectableDefenderIds: computed<ReadonlySet<string>>(
        () => new Set(automaticCasualtyId() === null ? candidates().filter(isCommandedByPerson).map(({ id }) => id) : []),
      ),
    };
  }),
  withMethods((store) => {
    const gameCoreStore = inject(GameCoreStore);
    const mapUiStore = inject(MapUiStore);

    /**
     * Runs `command` through GameCoreStore.dispatch() and forwards the
     * resulting events to MapUiStore (this store's own dispatches bypass
     * GameStore's bridge entirely, so nobody else would ever queue the
     * casualty-explosion/combat-outcome map effects otherwise) before
     * reacting to whatever this store itself owns.
     */
    function dispatchAndHandle(command: Command): void {
      const events = gameCoreStore.dispatch(command);
      mapUiStore.reactToEvents(events);
      handleEvents(events);
    }

    /** Reacts to events this store owns, whether they came from this store's own dispatch or another (not-yet-migrated) store's — see reactToEvents doc. */
    function handleEvents(events: readonly GameEngineEvent[]): void {
      for (const event of events) {
        switch (event.type) {
          case 'MissileStrikeDeclared': {
            const regionName = gameCoreStore.regions()[event.regionId]?.name ?? event.regionId;
            patchState(store, { missileStrikeMessage: `Missile strike declared on ${regionName}.` });
            break;
          }
          case 'CombatRejected':
            patchState(store, { combatRejectionReason: event.reason });
            break;
          case 'CombatRoundRolled':
            patchState(store, { combatRejectionReason: null });
            break;
          case 'CasualtyRemoved':
            patchState(store, { combatRejectionReason: null });
            break;
          case 'MissileStrikeResolved': {
            const missileName = gameCoreStore.units()[event.missileId]?.name ?? event.missileId;
            // An open combat board already shows the missile and its dice, so a toast would only cover it.
            const isOnBoard = store.combatRegionId() === event.regionId;
            patchState(store, {
              missileWarningMessage: isOnBoard
                ? null
                : event.outcome === 'miss'
                  ? `${missileName} missed its target${event.attackRoll === null ? '' : ` (rolled ${event.attackRoll})`}.`
                  : event.outcome === 'intercepted'
                    ? `${missileName} was intercepted before it reached the target.`
                    : null,
            });
            break;
          }
          case 'RegionCombatResolved': {
            // A sea zone isn't ownable — "captured" there means "won the naval
            // battle" (the enemy fleet was destroyed), not a territory flip.
            const isNaval = gameCoreStore.seaZones()[event.regionId] !== undefined;
            const ownerId = gameCoreStore.regions()[event.regionId]?.ownerId;
            const isTaken = events.some((other) => other.type === 'RegionCaptured' && other.regionId === event.regionId);
            const message = event.standaloneStrikeOutcome
              ? STANDALONE_STRIKE_MESSAGES[event.standaloneStrikeOutcome]
              : isNaval
                ? event.captured
                  ? 'Enemy fleet destroyed!'
                  : 'Your attacking force was destroyed.'
                : event.captured
                  ? isTaken
                    ? ownerId === event.attackerId
                      ? 'Region captured!'
                      : `Region liberated! It returns to ${gameCoreStore.state()?.players.find(({ id }) => id === ownerId)?.displayName ?? 'its owner'}.`
                    : 'Enemy force destroyed! The region stays with its owner.'
                  : event.attackerWon
                    ? 'Enemy force destroyed! No surviving capture-capable unit remained, so ownership did not change.'
                    : 'Attack failed — the region stays with its current owner.';
            patchState(store, {
              combatRejectionReason: null,
              combatOutcomeMessage: message,
              combatOutcomeWon: event.attackerWon,
              standaloneStrikeOutcome: event.standaloneStrikeOutcome ?? null,
              standaloneMissileResult: event.missileResult ?? null,
            });
            break;
          }
          case 'PhaseAdvanced':
          case 'TurnEnded':
            patchState(store, {
              combatRejectionReason: null,
              missileStrikeMessage: null,
              missileWarningMessage: null,
            });
            break;
          default:
            if (clearsAllRejectionBanners(event)) {
              patchState(store, { combatRejectionReason: null });
            }
        }
      }
    }

    return {
      /** Opens the combat board modal for a contested region (PROJECT_RULES.md sections 9-14). */
      openCombat(regionId: string): void {
        patchState(store, {
          combatRegionId: regionId,
          combatOutcomeMessage: null,
          combatOutcomeWon: null,
          standaloneStrikeOutcome: null,
          standaloneMissileResult: null,
          combatRejectionReason: null,
        });
      },
      /** For a new or loaded game: forgets everything about the previous one. */
      reset(): void {
        patchState(store, initialState);
      },
      closeCombat(): void {
        patchState(store, {
          combatRegionId: null,
          combatOutcomeMessage: null,
          combatOutcomeWon: null,
          standaloneStrikeOutcome: null,
          standaloneMissileResult: null,
        });
      },
      /** Rolls the next round of dice for whichever side is up in a region's Attack Phase battle. */
      rollCombat(playerId: string, regionId: string): void {
        dispatchAndHandle(new RollCombatCommand(playerId, regionId, gameCoreStore.units(), rules, gameCoreStore.factions()));
      },
      /** Arms one Reserve missile for a pending strike (PROJECT_RULES.md section 15) — first of two clicks; see fireMissile for the roll itself. */
      selectMissile(playerId: string, regionId: string, missileUnitId: string): void {
        dispatchAndHandle(
          new SelectMissileCommand(playerId, regionId, missileUnitId, gameCoreStore.units(), rules, gameCoreStore.factions()),
        );
      },
      /** Rolls the missile armed via selectMissile() — resolves interception/hit and removes it from Reserve either way (PROJECT_RULES.md section 15). */
      fireMissile(playerId: string, regionId: string): void {
        dispatchAndHandle(new FireMissileCommand(playerId, regionId, gameCoreStore.units(), rules, gameCoreStore.factions()));
      },
      /** Removes one unit as a casualty during a region's Attack Phase battle. */
      removeCasualty(playerId: string, regionId: string, unitInstanceId: string): void {
        const economyConfig = gameCoreStore.economyConfig();
        if (!economyConfig) {
          return;
        }
        dispatchAndHandle(
          new RemoveCasualtyCommand(
            playerId,
            regionId,
            unitInstanceId,
            gameCoreStore.units(),
            economyConfig,
            rules,
            gameCoreStore.factions(),
          ),
        );
      },
      /**
       * Reacts to events fired by another (not-yet-migrated) store's
       * dispatch that this store still cares about — today, just
       * `MissileStrikeDeclared` from AttackCommand (declaring a Rocket
       * System strike happens during Attack Moves, dispatched by whichever
       * store owns `attackRegion`). Called by GameStore's bridge alongside
       * its own remaining applyEvents switch.
       */
      reactToEvents(events: readonly GameEngineEvent[]): void {
        handleEvents(events);
      },
    };
  }),
);
