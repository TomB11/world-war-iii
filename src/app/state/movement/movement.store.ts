import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { RulesEngine } from '../../engine/rules-engine';
import { DeployUnitCommand } from '../../engine/commands/deploy-unit.command';
import { MoveUnitCommand } from '../../engine/commands/move-unit.command';
import { MoveUnitsCommand } from '../../engine/commands/move-units.command';
import { LoadUnitCommand } from '../../engine/commands/load-unit.command';
import { UnloadUnitCommand } from '../../engine/commands/unload-unit.command';
import { AttackCommand } from '../../engine/commands/attack.command';
import { AttackUnitsCommand } from '../../engine/commands/attack-units.command';
import { CancelAttackCommand } from '../../engine/commands/cancel-attack.command';
import { CancelMoveCommand } from '../../engine/commands/cancel-move.command';
import { Command } from '../../interfaces/command';
import { GameEngineEvent } from '../../interfaces/game-events';
import { UnitDragState } from '../../interfaces/map-types';
import { UnitInstance } from '../../models/unit-instance.model';
import { MOVEMENT_PHASES } from '../../core/constants/game.constants';
import { GameCoreStore } from '../core/game-core.store';
import { MapUiStore } from '../map/map-ui.store';
import { CombatStore } from '../combat/combat.store';
import { clearsAllRejectionBanners } from '../shared/rejection-event-routing';

interface MovementSlice {
  readonly movementRejectionReason: string | null;
  readonly submarineEncounter: {
    readonly playerId: string;
    readonly unitInstanceId: string;
    readonly targetSeaZoneId: string;
  } | null;
  readonly pendingUnitDrop: {
    readonly playerId: string;
    readonly unitInstanceIds: readonly string[];
    readonly destinationId: string;
    readonly action: 'move' | 'attack';
  } | null;
}

const initialState: MovementSlice = {
  movementRejectionReason: null,
  submarineEncounter: null,
  pendingUnitDrop: null,
};

const rules = new RulesEngine();

/**
 * Deploy/move/load/unload/attack (PROJECT_RULES.md sections 7/17/18/30) plus
 * the drag-and-drop + click-to-place orchestration that drives them from the
 * map. Replaces the movement slice of the old monolithic `GameStore`.
 */
export const MovementStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store) => {
    const gameCoreStore = inject(GameCoreStore);
    const mapUiStore = inject(MapUiStore);
    const combatStore = inject(CombatStore);

    /** Reacts to events this store owns, whether from this store's own dispatch or another (not-yet-migrated) store's/GameCoreStore's advancePhase/endTurn. */
    function handleEvents(events: readonly GameEngineEvent[]): void {
      for (const event of events) {
        switch (event.type) {
          case 'RegionContested':
          case 'MissileStrikeDeclared':
            patchState(store, { movementRejectionReason: null, submarineEncounter: null });
            break;
          case 'MovementRejected':
            patchState(store, { movementRejectionReason: event.reason });
            break;
          default:
            if (clearsAllRejectionBanners(event)) {
              patchState(store, { movementRejectionReason: null });
            }
            if (event.type === 'PhaseAdvanced' || event.type === 'TurnEnded') {
              patchState(store, { submarineEncounter: null, pendingUnitDrop: null });
            }
        }
      }
    }

    /** Runs `command` through GameCoreStore.dispatch() and forwards the resulting events to MapUiStore + CombatStore (this store's own dispatches bypass GameStore's bridge entirely) before reacting to whatever this store itself owns. */
    function dispatchAndHandle(command: Command): void {
      const events = gameCoreStore.dispatch(command);
      mapUiStore.reactToEvents(events);
      combatStore.reactToEvents(events);
      handleEvents(events);
    }

    return {
      /** For a new or loaded game: forgets everything about the previous one. */
      reset(): void {
        patchState(store, initialState);
      },
      deployUnit(playerId: string, unitId: string, regionId: string): void {
        dispatchAndHandle(new DeployUnitCommand(playerId, unitId, regionId, gameCoreStore.units(), rules));
      },
      moveUnit(playerId: string, unitInstanceId: string, destinationRegionId: string): void {
        dispatchAndHandle(
          new MoveUnitCommand(
            playerId,
            unitInstanceId,
            destinationRegionId,
            gameCoreStore.units(),
            gameCoreStore.factions(),
            rules,
          ),
        );
      },
      moveUnits(playerId: string, unitInstanceIds: readonly string[], destinationRegionId: string): void {
        dispatchAndHandle(
          new MoveUnitsCommand(
            playerId,
            unitInstanceIds,
            destinationRegionId,
            gameCoreStore.units(),
            gameCoreStore.factions(),
            rules,
          ),
        );
      },
      loadUnit(playerId: string, unitInstanceId: string, transportInstanceId: string): void {
        dispatchAndHandle(
          new LoadUnitCommand(playerId, unitInstanceId, transportInstanceId, gameCoreStore.units(), gameCoreStore.factions(), rules),
        );
      },
      unloadUnit(playerId: string, unitInstanceId: string, destinationRegionId: string): void {
        const economyConfig = gameCoreStore.economyConfig();
        if (!economyConfig) {
          return;
        }
        dispatchAndHandle(
          new UnloadUnitCommand(
            playerId,
            unitInstanceId,
            destinationRegionId,
            gameCoreStore.units(),
            economyConfig,
            gameCoreStore.factions(),
            rules,
          ),
        );
      },
      attackRegion(playerId: string, unitInstanceId: string, targetRegionId: string): void {
        const economyConfig = gameCoreStore.economyConfig();
        if (!economyConfig) {
          return;
        }
        dispatchAndHandle(
          new AttackCommand(
            playerId,
            unitInstanceId,
            targetRegionId,
            gameCoreStore.units(),
            economyConfig,
            gameCoreStore.factions(),
            rules,
          ),
        );
      },
      attackUnits(playerId: string, unitInstanceIds: readonly string[], targetRegionId: string): void {
        const economyConfig = gameCoreStore.economyConfig();
        if (!economyConfig) {
          return;
        }
        dispatchAndHandle(
          new AttackUnitsCommand(
            playerId,
            unitInstanceIds,
            targetRegionId,
            gameCoreStore.units(),
            economyConfig,
            gameCoreStore.factions(),
            rules,
          ),
        );
      },
      confirmPendingUnitDrop(quantity: number): void {
        const drop = store.pendingUnitDrop();
        if (!drop) {
          return;
        }
        const count = Math.min(Math.max(Math.trunc(quantity), 1), drop.unitInstanceIds.length);
        const ids = drop.unitInstanceIds.slice(0, count);
        patchState(store, { pendingUnitDrop: null });
        const economyConfig = gameCoreStore.economyConfig();
        if (drop.action === 'attack') {
          if (economyConfig) {
            dispatchAndHandle(
              new AttackUnitsCommand(
                drop.playerId,
                ids,
                drop.destinationId,
                gameCoreStore.units(),
                economyConfig,
                gameCoreStore.factions(),
                rules,
              ),
            );
          }
        } else {
          dispatchAndHandle(
            new MoveUnitsCommand(
              drop.playerId,
              ids,
              drop.destinationId,
              gameCoreStore.units(),
              gameCoreStore.factions(),
              rules,
            ),
          );
        }
      },
      cancelPendingUnitDrop(): void {
        patchState(store, { pendingUnitDrop: null });
      },
      /**
       * A submarine entering an occupied sea zone can either submerge past
       * non-detecting ships or contest it. This arms that choice only when
       * the exact target is legal for both actions.
       */
      beginSubmarineEncounter(
        playerId: string,
        unitInstanceId: string,
        targetSeaZoneId: string,
      ): boolean {
        const state = gameCoreStore.state();
        const unit = state ? rules.getUnitInstance(state, unitInstanceId) : null;
        if (
          !state ||
          !unit ||
          unit.ownerId !== playerId ||
          !gameCoreStore.units()[unit.unitId]?.submarineSurpriseAttack ||
          !rules.getTacticalMoveDestinations(state, unit, gameCoreStore.units(), gameCoreStore.factions()).includes(
            targetSeaZoneId,
          ) ||
          !rules.getLegalAttackTargets(state, unit, gameCoreStore.units(), gameCoreStore.factions()).includes(
            targetSeaZoneId,
          )
        ) {
          return false;
        }
        patchState(store, {
          submarineEncounter: { playerId, unitInstanceId, targetSeaZoneId },
        });
        return true;
      },
      passThroughSubmarineEncounter(): void {
        const encounter = store.submarineEncounter();
        if (!encounter) {
          return;
        }
        patchState(store, { submarineEncounter: null });
        dispatchAndHandle(
          new MoveUnitCommand(
            encounter.playerId,
            encounter.unitInstanceId,
            encounter.targetSeaZoneId,
            gameCoreStore.units(),
            gameCoreStore.factions(),
            rules,
          ),
        );
      },
      attackSubmarineEncounter(): void {
        const encounter = store.submarineEncounter();
        if (!encounter) {
          return;
        }
        patchState(store, { submarineEncounter: null });
        const economyConfig = gameCoreStore.economyConfig();
        if (!economyConfig) {
          return;
        }
        dispatchAndHandle(
          new AttackCommand(
            encounter.playerId,
            encounter.unitInstanceId,
            encounter.targetSeaZoneId,
            gameCoreStore.units(),
            economyConfig,
            gameCoreStore.factions(),
            rules,
          ),
        );
      },
      /** Undoes this unit's last Attack Moves attack before the phase is advanced (see CancelAttackCommand). */
      cancelAttack(playerId: string, unitInstanceId: string): void {
        const economyConfig = gameCoreStore.economyConfig();
        if (!economyConfig) {
          return;
        }
        dispatchAndHandle(
          new CancelAttackCommand(playerId, unitInstanceId, gameCoreStore.units(), economyConfig, rules),
        );
      },
      /** Cancels this unit's latest move, boarding or landing and restores its prior movement points. */
      cancelMove(playerId: string, unitInstanceId: string): void {
        dispatchAndHandle(new CancelMoveCommand(playerId, unitInstanceId, gameCoreStore.units(), rules));
      },
      /** Whether this unit's last attack can be cancelled right now, and if not, why (RulesEngine.checkCancelAttack). */
      cancelAttackCheck(unitInstanceId: string): { readonly allowed: boolean; readonly reason: string | null } {
        const state = gameCoreStore.state();
        if (!state) {
          return { allowed: false, reason: null };
        }
        const check = rules.checkCancelAttack(state, unitInstanceId, gameCoreStore.units());
        return { allowed: check.record !== null, reason: check.reason };
      },
      /** Whether this unit's latest move or boarding can be cancelled right now, and if not, why (RulesEngine.checkCancelMove). */
      cancelMoveCheck(unitInstanceId: string): { readonly allowed: boolean; readonly reason: string | null } {
        const state = gameCoreStore.state();
        if (!state) {
          return { allowed: false, reason: null };
        }
        const check = rules.checkCancelMove(state, unitInstanceId, gameCoreStore.units());
        return { allowed: check.record !== null, reason: check.reason };
      },
      /**
       * Read-only preview of a unit's legal plain-move destinations. Plain
       * moves only happen during Tactical Moves (friendly territory only) —
       * with one exception (PROJECT_RULES.md section 7): naval units may
       * also reposition through sea zones during Attack Moves, so a
       * transport can load, sail, and amphibious-assault-unload its cargo
       * all in one phase (see MoveUnitCommand). Everything else returns []
       * outside Tactical Moves — Attack Moves is otherwise attack-only (see
       * legalAttackTargets).
       */
      legalMoveDestinations(unitInstanceId: string): readonly string[] {
        const state = gameCoreStore.state();
        const unit = state ? rules.getUnitInstance(state, unitInstanceId) : null;
        // A unit that fought this turn stays put (MoveUnitCommand), so it is never offered with the rest of its stack.
        if (!state || !unit || unit.hasFoughtThisTurn) {
          return [];
        }
        const isNavalRepositioning =
          state.phase === 'attackMoves' && gameCoreStore.units()[unit.unitId]?.category === 'naval';
        if (state.phase !== 'tacticalMoves' && !isNavalRepositioning) {
          return [];
        }
        return rules.getTacticalMoveDestinations(state, unit, gameCoreStore.units(), gameCoreStore.factions());
      },
      /** Read-only preview of a unit's legal attack targets, delegated to RulesEngine. */
      legalAttackTargets(unitInstanceId: string): readonly string[] {
        const state = gameCoreStore.state();
        const unit = state ? rules.getUnitInstance(state, unitInstanceId) : null;
        if (!state || !unit) {
          return [];
        }
        return rules.getLegalAttackTargets(state, unit, gameCoreStore.units(), gameCoreStore.factions());
      },
      /**
       * Which unit of a stack leads a drag, since the map shows that unit's
       * targets: the first that can still attack (or, in Tactical Moves,
       * still move; aboard a ship, go ashore), so one that already acted never
       * hides what the others can do.
       */
      leadUnitOf(stack: readonly UnitInstance[]): UnitInstance | null {
        const state = gameCoreStore.state();
        const units = gameCoreStore.units();
        const factions = gameCoreStore.factions();
        const canAct = (unit: UnitInstance): boolean =>
          state !== null &&
          (unit.transportedBy !== null
            ? rules.getReachableUnloads(state, unit, units, factions).size > 0
            : state.phase === 'attackMoves'
              ? rules.getLegalAttackTargets(state, unit, units, factions).length > 0
              : !unit.hasFoughtThisTurn && rules.getTacticalMoveDestinations(state, unit, units, factions).length > 0);
        return stack.find(canAct) ?? stack.find((unit) => !unit.hasFoughtThisTurn) ?? stack[0] ?? null;
      },
      /** Sea-zone drop targets that would load this unit onto a transport there (PROJECT_RULES.md section 30). */
      loadableTransportTargets(unitInstanceId: string): readonly { seaZoneId: string; transportId: string }[] {
        const state = gameCoreStore.state();
        const unit = state ? rules.getUnitInstance(state, unitInstanceId) : null;
        if (!state || !unit) {
          return [];
        }
        return rules.getLoadableTransportTargets(state, unit, gameCoreStore.units(), gameCoreStore.factions());
      },
      /** Resolves a sea-zone drop to an own or a teammate's naval unit even when loading is invalid, so the engine can explain the exact capacity rule. */
      transportDropTarget(unitInstanceId: string, seaZoneId: string): string | null {
        const state = gameCoreStore.state();
        const unit = state ? rules.getUnitInstance(state, unitInstanceId) : null;
        return state && unit
          ? rules.getTransportDropTarget(state, unit, seaZoneId, gameCoreStore.units(), gameCoreStore.factions())
          : null;
      },
      /** Regions an embarked unit could leave its transport for: adjacent coasts, or anywhere in flying range for aircraft (PROJECT_RULES.md section 30). */
      unloadDestinations(unitInstanceId: string): readonly string[] {
        const state = gameCoreStore.state();
        const unit = state ? rules.getUnitInstance(state, unitInstanceId) : null;
        if (!state || !unit) {
          return [];
        }
        return [...rules.getReachableUnloads(state, unit, gameCoreStore.units(), gameCoreStore.factions()).keys()];
      },
      /** Regions (or, for naval units, sea zones) a Reserve unit could be deployed to right now (PROJECT_RULES.md section 18). */
      deployDestinations(unitId: string): readonly string[] {
        const state = gameCoreStore.state();
        if (!state) {
          return [];
        }
        return rules.getDeployDestinations(state, state.activePlayerId, unitId, gameCoreStore.units());
      },
      /**
       * Surfaces a drag-and-drop drop that the map component detected as
       * illegal (dropTarget isn't in loadTargets/attackTargets/moveDestinations)
       * before ever reaching a command — there's no engine event to react
       * to, so this sets the same signal MovementRejected normally would.
       */
      reportInvalidDestination(): void {
        patchState(store, { movementRejectionReason: 'That is not a legal destination for this unit.' });
        gameCoreStore.notifyRejection('That is not a legal destination for this unit.');
      },
      /**
       * Reacts to events fired by another store's dispatch that this store
       * still cares about — GameCoreStore's advancePhase()/endTurn()
       * (PhaseAdvanced/TurnEnded clear the stale banner) today, since those
       * don't go through this store's own dispatchAndHandle. Called by
       * GameStore's bridge alongside its own remaining applyEvents switch.
       */
      reactToEvents(events: readonly GameEngineEvent[]): void {
        handleEvents(events);
      },
    };
  }),
  withMethods((store) => {
    const gameCoreStore = inject(GameCoreStore);
    const mapUiStoreForActions = inject(MapUiStore);
    function resolveDrop(drag: UnitDragState, dropTargetId: string | null): void {
      const state = gameCoreStore.state();
      const activePlayerId = state?.activePlayerId;
      if (!state || !dropTargetId || !activePlayerId) {
        return;
      }
      if (drag.unloadTargets.includes(dropTargetId)) {
        store.unloadUnit(activePlayerId, drag.unitInstanceId, dropTargetId);
        return;
      }
      // Enemy ships there: an aircraft attacks them, even next to an own carrier it could board.
      const loadTransportId = drag.attackTargets.includes(dropTargetId)
        ? null
        : (drag.loadTargets.get(dropTargetId) ?? store.transportDropTarget(drag.unitInstanceId, dropTargetId));
      if (loadTransportId) {
        store.loadUnit(activePlayerId, drag.unitInstanceId, loadTransportId);
        return;
      }
      if (
        drag.attackTargets.includes(dropTargetId) &&
        drag.moveDestinations.includes(dropTargetId) &&
        store.beginSubmarineEncounter(activePlayerId, drag.unitInstanceId, dropTargetId)
      ) {
        return;
      }
      const action =
        drag.attackTargets.includes(dropTargetId)
          ? 'attack'
          : drag.moveDestinations.includes(dropTargetId)
            ? 'move'
            : null;
      const eligibleIds = action
        ? drag.unitInstanceIds.filter((unitInstanceId) => {
            const unit = rules.getUnitInstance(state, unitInstanceId);
            if (!unit || unit.ownerId !== activePlayerId) {
              return false;
            }
            return action === 'attack'
              ? store.legalAttackTargets(unitInstanceId).includes(dropTargetId)
              : store.legalMoveDestinations(unitInstanceId).includes(dropTargetId);
          })
        : [];
      if (!action || eligibleIds.length === 0) {
        store.reportInvalidDestination();
        return;
      }
      const firstId = eligibleIds[0];
      if (!firstId) {
        store.reportInvalidDestination();
        return;
      }
      if (eligibleIds.length === 1) {
        if (action === 'attack') {
          store.attackRegion(activePlayerId, firstId, dropTargetId);
        } else {
          store.moveUnit(activePlayerId, firstId, dropTargetId);
        }
        return;
      }
      patchState(store, {
        pendingUnitDrop: {
          playerId: activePlayerId,
          unitInstanceIds: eligibleIds,
          destinationId: dropTargetId,
          action,
        },
      });
    }

    /**
     * Everything one unit, with its like next to it, can be dragged to right
     * now. Embarked units resolve the coasts they can land on as unloads and
     * form a stack only with cargo of the same ship. Null for a unit that
     * isn't the active player's, has no moves left, or outside a movement phase.
     */
    function dragOf(unitInstanceId: string): UnitDragState | null {
      const state = gameCoreStore.state();
      if (!state || !MOVEMENT_PHASES.includes(state.phase)) {
        return null;
      }
      const unit = rules.getUnitInstance(state, unitInstanceId);
      if (!unit || unit.ownerId !== state.activePlayerId || unit.movesRemaining <= 0) {
        return null;
      }
      const embarked = unit.transportedBy !== null;
      const unloadTargets = embarked ? store.unloadDestinations(unitInstanceId) : [];
      const moveDestinations = embarked
        ? state.phase === 'tacticalMoves'
          ? unloadTargets
          : []
        : store.legalMoveDestinations(unitInstanceId);
      const attackTargets =
        state.phase === 'attackMoves'
          ? embarked
            ? unloadTargets
            : store.legalAttackTargets(unitInstanceId)
          : [];
      const loadTargets = new Map<string, string>();
      if (!embarked) {
        for (const target of store.loadableTransportTargets(unitInstanceId)) {
          loadTargets.set(target.seaZoneId, target.transportId);
        }
      }
      return {
        unitInstanceId,
        unitInstanceIds: state.units
          .filter(
            (candidate) =>
              candidate.regionId === unit.regionId &&
              candidate.ownerId === unit.ownerId &&
              candidate.unitId === unit.unitId &&
              candidate.transportedBy === unit.transportedBy &&
              candidate.movesRemaining > 0,
          )
          .map((candidate) => candidate.id),
        unitId: unit.unitId,
        originId: unit.regionId,
        moveDestinations,
        attackTargets,
        unloadTargets,
        loadTargets,
      };
    }

    return {
    /**
     * Arms a click-to-place deploy: the map highlights every legal
     * destination for this Reserve unit, and the next canvas click on one
     * of them deploys it there (see resolvePendingActionAt).
     */
    armDeployUnit(unitId: string): void {
      mapUiStoreForActions.armPendingAction({
        kind: 'deploy',
        subjectId: unitId,
        destinations: store.deployDestinations(unitId),
      });
    },
    /** Arms a click-to-place unload: same flow as armDeployUnit, but for an embarked unit's disembark destinations. */
    armUnloadUnit(unitInstanceId: string): void {
      mapUiStoreForActions.armPendingAction({
        kind: 'unload',
        subjectId: unitInstanceId,
        destinations: store.unloadDestinations(unitInstanceId),
      });
    },
    /**
     * Resolves an armed deploy/unload against a clicked region or sea-zone
     * id (or null, e.g. empty ocean) — a click outside the highlighted
     * destinations just cancels quietly, same as clicking away from a
     * selection elsewhere in this app. Returns whether an action was
     * armed, so WorldMapComponent knows to skip its normal click handling
     * either way.
     */
    resolvePendingActionAt(targetId: string | null): boolean {
      const action = mapUiStoreForActions.pendingAction();
      if (!action) {
        return false;
      }
      const activePlayerId = gameCoreStore.state()?.activePlayerId;
      if (activePlayerId && targetId && action.destinations.includes(targetId)) {
        if (action.kind === 'deploy') {
          store.deployUnit(activePlayerId, action.subjectId, targetId);
        } else {
          store.unloadUnit(activePlayerId, action.subjectId, targetId);
        }
      }
      mapUiStoreForActions.clearPendingAction();
      return true;
    },
    /** What picking this unit up on the map allows (see dragOf). */
    unitDragOf(unitInstanceId: string): UnitDragState | null {
      return dragOf(unitInstanceId);
    },
    /**
     * Starts a unit drag that originates outside the map canvas (e.g. a
     * unit card in RegionInfoPanelComponent) so it can be dropped onto a
     * region the same way a canvas-originated drag is — see
     * WorldMapComponent, which owns the actual region hit-testing once
     * this is armed. No-op for a unit that can't be dragged (see dragOf).
     */
    startExternalUnitDrag(unitInstanceId: string): void {
      const drag = dragOf(unitInstanceId);
      if (drag) {
        mapUiStoreForActions.startExternalDrag(drag);
      }
    },
    /**
     * Resolves a dropped stack. Non-stack actions stay immediate; grouped
     * movement/attacks arm the quantity dialog when more than one matching
     * unit can perform the same action.
     */
    resolveUnitDrop(drag: UnitDragState, dropTargetId: string | null): void {
      resolveDrop(drag, dropTargetId);
    },
    /** Resolves an in-progress external unit drag and clears its transient map state. */
    resolveExternalDrop(dropTargetId: string | null): void {
      const drag = mapUiStoreForActions.externalDrag();
      if (drag) {
        resolveDrop(drag, dropTargetId);
      }
      mapUiStoreForActions.endExternalDrag();
    },
    };
  }),
);
