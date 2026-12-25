import { Injectable, effect, inject } from '@angular/core';
import { GameCoreStore } from '../state/core/game-core.store';
import { MapUiStore } from '../state/map/map-ui.store';
import { CombatStore } from '../state/combat/combat.store';
import { MovementStore } from '../state/movement/movement.store';
import { EconomyStore } from '../state/economy/economy.store';
import { CyberAttackStore } from '../state/cyber/cyber-attack.store';
import { AiStore } from '../state/ai/ai.store';
import { routeTurnCycleEvents } from '../state/shared/route-turn-cycle-events';
import { AiActionUnits } from '../models/ai-turn-summary.model';
import { GamePhase, GameState } from '../models/game-state.model';
import { AiAttackPlan, AiSealift, AiStrikePlan, AiTransportOrder } from '../models/ai-plan.model';
import { AiContext } from '../interfaces/ai-context';
import { AiDecisionEngine } from '../engine/ai/ai-decision-engine';
import { RulesEngine } from '../engine/rules-engine';

/**
 * Hard bailout against an AI faction with no legal action anywhere in some
 * phase (should never happen, but CODING_STANDARTS.md section 13 — never
 * crash or hang silently). Comfortably above a worst-case turn: 6 factions x
 * 7 phases would be ~42 dispatches even with nothing happening, so this
 * covers many consecutive AI factions' turns before tripping.
 */
const MAX_DISPATCHES_PER_TRIGGER = 300;
/** Safety net for one region's combat loop — a battle can run many rounds, but each round is only a handful of steps, so this comfortably covers a very long fight. */
const MAX_COMBAT_STEPS_PER_REGION = 200;

/**
 * Solo Command Mode orchestrator: drives every AI-controlled faction's full
 * turn using ONLY each feature store's existing public dispatch methods —
 * never bypassing the Command pattern, exactly like a human UI action would.
 * GameCoreStore.dispatch() is fully synchronous, so a whole back-to-back run
 * of AI factions completes within one JS task: near-instant, then presented
 * to the human as a single dismissable per-faction summary
 * (AiStore.narrateAiAction / beginAiTurnLog / finishAiTurnLog /
 * AiTurnSummaryComponent) they review at their own pace before continuing —
 * not transient toasts, and not animated step-by-step.
 *
 * Provided in root and force-instantiated once from GameScreenComponent
 * (same pattern GameStore itself already uses) so its constructor effect()
 * starts watching state immediately.
 */
@Injectable({ providedIn: 'root' })
export class AiTurnService {
  private readonly gameCoreStore = inject(GameCoreStore);
  private readonly mapUiStore = inject(MapUiStore);
  private readonly combatStore = inject(CombatStore);
  private readonly movementStore = inject(MovementStore);
  private readonly economyStore = inject(EconomyStore);
  private readonly cyberAttackStore = inject(CyberAttackStore);
  private readonly aiStore = inject(AiStore);
  private readonly decisionEngine = new AiDecisionEngine();
  private readonly rules = new RulesEngine();
  private running = false;

  constructor() {
    effect(() => {
      this.gameCoreStore.state();
      if (!this.running && this.gameCoreStore.victoryStatus() === null && this.aiStore.isActivePlayerAiControlled()) {
        this.runAiTurns();
      }
    });
  }

  /**
   * Drives consecutive AI factions' turns back-to-back until control reaches a
   * human player, then hands the human a single dismissable summary of
   * everything every AI faction just did. Stops between phases as soon as
   * someone wins; if the player chooses to play on, the constructor's effect
   * resumes here and the log carries on where it left off.
   */
  private runAiTurns(): void {
    this.running = true;
    try {
      let dispatches = 0;
      while (dispatches < MAX_DISPATCHES_PER_TRIGGER) {
        const state = this.gameCoreStore.state();
        if (!state || this.gameCoreStore.victoryStatus() !== null || !this.aiStore.isActivePlayerAiControlled()) {
          return;
        }
        this.runPhaseStep(state.activePlayerId, state.phase);
        dispatches += 1;
      }
      const stuckState = this.gameCoreStore.state();
      if (stuckState) {
        // eslint-disable-next-line no-console
        console.error(
          `[AiTurnService] Hit the ${MAX_DISPATCHES_PER_TRIGGER}-dispatch cap for player "${stuckState.activePlayerId}" without reaching a human turn — forcing endTurn.`,
        );
        this.endTurn(stuckState.activePlayerId);
      }
    } finally {
      if (!this.aiStore.isActivePlayerAiControlled()) {
        this.aiStore.finishAiTurnLog();
        this.aiStore.beginAiTurnLog();
      }
      this.running = false;
    }
  }

  /** Runs `playerId` through GameCoreStore.advancePhase() and forwards the resulting events to every store whose reactToEvents cares — mirrors what a UI-driven AdvancePhaseBarComponent click does. */
  private advancePhase(playerId: string): void {
    routeTurnCycleEvents(this.gameCoreStore.advancePhase(playerId), {
      mapUiStore: this.mapUiStore,
      combatStore: this.combatStore,
      movementStore: this.movementStore,
      economyStore: this.economyStore,
      cyberAttackStore: this.cyberAttackStore,
    });
  }

  /** Runs `playerId` through GameCoreStore.endTurn() and forwards the resulting events — see advancePhase. */
  private endTurn(playerId: string): void {
    routeTurnCycleEvents(this.gameCoreStore.endTurn(playerId), {
      mapUiStore: this.mapUiStore,
      combatStore: this.combatStore,
      movementStore: this.movementStore,
      economyStore: this.economyStore,
      cyberAttackStore: this.cyberAttackStore,
    });
  }

  private runPhaseStep(playerId: string, phase: GamePhase): void {
    switch (phase) {
      case 'buyUnits':
        this.runBuyUnits(playerId);
        return;
      case 'attackMoves':
        this.runAttackMoves(playerId);
        return;
      case 'attack':
        this.runAttackPhase(playerId);
        return;
      case 'tacticalMoves':
        this.runTacticalMoves(playerId);
        return;
      case 'placeNewUnits':
        this.runPlaceNewUnits(playerId);
        return;
      case 'cyberAttack':
        this.runCyberAttack(playerId);
        return;
      case 'collectIncome':
        this.endTurn(playerId);
        return;
    }
  }

  /** Everything a decision needs to know, read fresh — null outside a running Solo Command game. */
  private context(playerId: string): AiContext | null {
    const state = this.gameCoreStore.state();
    const economyConfig = this.gameCoreStore.economyConfig();
    const strategy = this.aiStore.aiStrategy();
    if (!state?.aiConfig || !economyConfig || !strategy) {
      return null;
    }
    const unitCatalog = this.gameCoreStore.units();
    return {
      state,
      playerId,
      unitCatalog,
      factions: this.gameCoreStore.factions(),
      economyConfig,
      strategy,
      doctrine: strategy.doctrines[state.aiConfig.doctrine],
      rules: this.rules,
      odds: this.decisionEngine.oddsFor(unitCatalog),
      canSabotage: this.aiStore.aiDifficultyPreset()?.sabotageEnabled ?? false,
    };
  }

  /**
   * Threat Track and difficulty bonuses, then spending: first enough public
   * spending to keep the people calm, then whichever units the situation on
   * the map calls for (AiReinforcementPlanner), then surplus back into
   * Citizen Satisfaction.
   */
  private runBuyUnits(playerId: string): void {
    this.applyThreatIncrement(playerId);
    this.applyDifficultyPerTurnBonus(playerId);

    const context = this.context(playerId);
    if (context) {
      const plan = this.decisionEngine.planPurchases(context);
      const playerName = this.gameCoreStore.activePlayer()?.displayName ?? playerId;
      if (plan.publicSpending > 0) {
        const before = this.gameCoreStore.activePlayer()?.citizenSatisfaction ?? 0;
        this.economyStore.raiseCitizenSatisfaction(playerId, plan.publicSpending);
        const after = this.gameCoreStore.activePlayer()?.citizenSatisfaction ?? before;
        if (after > before) {
          this.aiStore.narrateAiAction(playerId, {
            kind: 'spending',
            message: `${playerName} raised Citizen Satisfaction by ${after - before} (now ${after}).`,
          });
        }
      }
      const bought: string[] = [];
      for (const unitId of plan.unitIds) {
        const treasuryBefore = this.gameCoreStore.activePlayer()?.treasury ?? 0;
        this.economyStore.purchaseUnit(playerId, unitId, 1);
        if ((this.gameCoreStore.activePlayer()?.treasury ?? 0) < treasuryBefore) {
          bought.push(unitId);
        }
      }
      if (bought.length > 0) {
        this.aiStore.narrateAiAction(playerId, {
          kind: 'purchase',
          message: `${playerName} bought ${this.formatUnitPurchases(bought)}.`,
          units: this.countUnits(bought),
        });
      }
    }
    this.advancePhase(playerId);
  }

  /**
   * Rulebook "Threat Track": increments the shared counter and applies
   * whichever one-time bonus (if any) was just crossed. 'totalWar' isn't
   * applied here at all: IncrementThreatCommand itself sets the permanent
   * aiConfig.totalWarActive flag, read later by runAttackMoves. Does nothing on
   * difficulties without the Threat Track (everything below Nightmare).
   */
  private applyThreatIncrement(playerId: string): void {
    if (!this.aiStore.isThreatTrackEnabled()) {
      return;
    }
    this.aiStore.incrementThreat(playerId);
    const threshold = this.aiStore.lastThreatCrossedThreshold();
    if (!threshold) {
      return;
    }
    const playerName = this.gameCoreStore.activePlayer()?.displayName ?? playerId;
    switch (threshold.bonus) {
      case 'treasury':
        this.aiStore.grantFreeTreasury(playerId, threshold.amount ?? 0, 'Threat Track');
        this.aiStore.narrateAiAction(playerId, {
          kind: 'treasury',
          message: `${playerName}'s Threat Track grants +${threshold.amount ?? 0} treasury.`,
        });
        return;
      case 'freeCyberAttack': {
        const context = this.context(playerId);
        const targetPlayerId = context ? this.decisionEngine.pickHackTarget(context) : null;
        if (targetPlayerId) {
          const targetTreasuryBefore = context?.state.players.find((candidate) => candidate.id === targetPlayerId)?.treasury ?? 0;
          this.aiStore.freeCyberAttack(playerId, targetPlayerId);
          this.narrateFreeCyberResult(playerId, targetPlayerId, targetTreasuryBefore, 'Threat Track');
        }
        return;
      }
      case 'freeInfantry':
        if (threshold.unitId && threshold.quantity) {
          this.aiStore.grantFreeUnits(playerId, threshold.unitId, threshold.quantity);
          this.aiStore.narrateAiAction(playerId, {
            kind: 'purchase',
            message: `${playerName}'s Threat Track grants ${threshold.quantity}x free units.`,
            units: [{ unitId: threshold.unitId, quantity: threshold.quantity }],
          });
        }
        return;
      case 'freeMissileStrike': {
        const context = this.context(playerId);
        const targetRegionId = context ? this.decisionEngine.pickMissileTarget(context) : null;
        if (context && targetRegionId) {
          const targetOwnerIds = this.hostileOwnerIds(context.state, targetRegionId, playerId);
          this.aiStore.applyFreeMissileStrike(playerId, targetRegionId);
          const regionName = this.gameCoreStore.regions()[targetRegionId]?.name ?? targetRegionId;
          this.aiStore.narrateAiAction(playerId, {
            kind: 'missile',
            message: `${playerName}'s Threat Track triggers a free missile strike on ${regionName}.`,
            targetOwnerIds,
          });
        }
        return;
      }
      case 'totalWar':
        return;
    }
  }

  /**
   * Solo Command Mode difficulty (rulebook section 8): grants this turn's
   * per-turn treasury bonus (Hard/Nightmare; Easy/Normal are 0, a harmless
   * no-op) and, on Nightmare, a bonus hack every N completed turns for this
   * faction (PlayerState.aiTurnCounter, just bumped by applyThreatIncrement
   * above via IncrementThreatCommand).
   */
  private applyDifficultyPerTurnBonus(playerId: string): void {
    const preset = this.aiStore.aiDifficultyPreset();
    if (!preset) {
      return;
    }

    if (preset.treasuryPerTurn !== 0) {
      this.aiStore.grantFreeTreasury(playerId, preset.treasuryPerTurn, 'Difficulty');
    }

    if (preset.freeCyberAttackEveryNTurns > 0) {
      const aiTurnCounter = this.gameCoreStore.activePlayer()?.aiTurnCounter ?? 0;
      if (aiTurnCounter > 0 && aiTurnCounter % preset.freeCyberAttackEveryNTurns === 0) {
        const context = this.context(playerId);
        const targetPlayerId = context ? this.decisionEngine.pickHackTarget(context) : null;
        if (targetPlayerId) {
          const targetTreasuryBefore = context?.state.players.find((candidate) => candidate.id === targetPlayerId)?.treasury ?? 0;
          this.aiStore.freeCyberAttack(playerId, targetPlayerId);
          this.narrateFreeCyberResult(playerId, targetPlayerId, targetTreasuryBefore, 'Nightmare difficulty');
        }
      }
    }
  }

  /**
   * One Cyber Attack action at most: whichever of influence, hack or sabotage
   * promises the best return this turn (planCyberAction), or none at all.
   */
  private runCyberAttack(playerId: string): void {
    const context = this.context(playerId);
    const treasury = this.gameCoreStore.activePlayer()?.treasury ?? 0;
    const plan =
      context && treasury >= context.economyConfig.cyberAttackCost
        ? this.decisionEngine.planCyberAction(context)
        : null;
    switch (plan?.action) {
      case 'hack':
        this.performHack(playerId, plan.targetPlayerId);
        break;
      case 'influence':
        this.performInfluence(playerId, plan.targetRegionId);
        break;
      case 'sabotage':
        this.performSabotage(playerId, plan.targetPlayerId, plan.targetRegionId);
        break;
      case undefined:
        break;
    }
    this.advancePhase(playerId);
  }

  private performHack(playerId: string, targetPlayerId: string): void {
    this.cyberAttackStore.hack(playerId, targetPlayerId);
    const outcome = this.cyberAttackStore.cyberAttackResultMessage() ?? 'Hack result unavailable.';
    this.aiStore.narrateAiAction(playerId, {
      kind: 'hack',
      message: `Hack against ${this.playerName(targetPlayerId)}: ${outcome}`,
      targetOwnerIds: [targetPlayerId],
    });
  }

  private performInfluence(playerId: string, targetRegionId: string): void {
    const state = this.gameCoreStore.state();
    const targetOwnerIds = state ? this.hostileOwnerIds(state, targetRegionId, playerId) : [];
    this.cyberAttackStore.politicalInfluence(playerId, targetRegionId);
    const outcome = this.cyberAttackStore.cyberAttackResultMessage() ?? 'Influence result unavailable.';
    this.aiStore.narrateAiAction(playerId, {
      kind: 'influence',
      message: `Political Influence in ${this.locationName(targetRegionId)}: ${outcome}`,
      targetOwnerIds,
    });
  }

  private performSabotage(playerId: string, targetPlayerId: string, targetRegionId: string): void {
    this.aiStore.aiSabotage(playerId, targetPlayerId, targetRegionId);
    this.aiStore.narrateAiAction(playerId, {
      kind: 'sabotage',
      message: `${this.playerName(playerId)} sabotages ${this.locationName(targetRegionId)}, owned by ${this.playerName(targetPlayerId)}.`,
      targetOwnerIds: [targetPlayerId],
    });
  }

  /**
   * Launches the best attack the map offers, looks again, and repeats until
   * nothing is worth attacking or the doctrine's limit is reached. By land,
   * by air and by sea are weighed together, so a landing can join a land
   * attack on the same target (AiAttackPlanner).
   */
  private runAttackMoves(playerId: string): void {
    const attemptedTargetIds = new Set<string>();
    let captures = 0;
    for (let attack = 0; ; attack += 1) {
      const context = this.context(playerId);
      if (!context || attack >= this.decisionEngine.attackLimit(context)) {
        break;
      }
      const plan = this.decisionEngine.planAttack(context, attemptedTargetIds, captures);
      if (!plan) {
        break;
      }
      attemptedTargetIds.add(plan.targetId);
      if (this.executeAttack(playerId, plan)) {
        captures += 1;
      }
    }
    this.launchStrikes(playerId);
    this.advancePhase(playerId);
  }

  /** Fires the missiles no ground attack needed at whatever they hurt most; several may hit the same region. */
  private launchStrikes(playerId: string): void {
    for (let plan = this.nextStrike(playerId); plan; plan = this.nextStrike(playerId)) {
      if (!this.declareStrike(playerId, plan.launcherId, plan.targetId)) {
        return;
      }
    }
  }

  private nextStrike(playerId: string): AiStrikePlan | null {
    const context = this.context(playerId);
    return context ? this.decisionEngine.planStrike(context) : null;
  }

  /** Declares one missile strike; returns whether it was accepted. */
  private declareStrike(playerId: string, launcherId: string, targetId: string): boolean {
    const state = this.gameCoreStore.state();
    this.movementStore.attackRegion(playerId, launcherId, targetId);
    const isDeclared = this.gameCoreStore.state()?.missileDeclarations[targetId]?.includes(launcherId) === true;
    if (isDeclared && state) {
      this.aiStore.narrateAiAction(playerId, {
        kind: 'missile',
        message: `Aimed a missile at ${this.locationName(targetId)}.`,
        targetOwnerIds: this.hostileOwnerIds(state, targetId, playerId),
        units: this.countUnits(state.units.filter((unit) => unit.id === launcherId).map((unit) => unit.unitId)),
      });
    }
    return isDeclared;
  }

  /** Carries out one attack plan; returns whether any unit actually got there. */
  private executeAttack(playerId: string, plan: AiAttackPlan): boolean {
    const stateBefore = this.gameCoreStore.state();
    if (!stateBefore) {
      return false;
    }
    for (const launcherId of plan.strikeLauncherIds) {
      this.declareStrike(playerId, launcherId, plan.targetId);
    }
    for (const unitId of plan.unitIds) {
      this.movementStore.attackRegion(playerId, unitId, plan.targetId);
    }
    for (const lift of plan.sealifts) {
      this.executeSealift(playerId, lift, plan.targetId);
    }
    const plannedIds = new Set([...plan.unitIds, ...plan.sealifts.flatMap((lift) => lift.landingUnitIds)]);
    const arrived = (this.gameCoreStore.state()?.units ?? []).filter(
      (unit) => plannedIds.has(unit.id) && unit.regionId === plan.targetId,
    );
    if (arrived.length === 0) {
      return false;
    }
    this.narrateAttack(
      playerId,
      stateBefore,
      plan.targetId,
      arrived.map((unit) => unit.unitId),
      plan.sealifts.length > 0,
    );
    return true;
  }

  private executeSealift(playerId: string, lift: AiSealift, targetId: string): void {
    this.sail(playerId, lift.transportId, lift.pickupZoneId);
    for (const unitId of lift.boardingUnitIds) {
      this.movementStore.loadUnit(playerId, unitId, lift.transportId);
    }
    this.sail(playerId, lift.transportId, lift.dropZoneId);
    for (const unitId of lift.landingUnitIds) {
      this.movementStore.unloadUnit(playerId, unitId, targetId);
    }
  }

  private sail(playerId: string, shipId: string, zoneId: string): void {
    const ship = this.gameCoreStore.state()?.units.find((unit) => unit.id === shipId);
    if (ship && ship.regionId !== zoneId) {
      this.movementStore.moveUnit(playerId, shipId, zoneId);
    }
  }

  /** `stateBefore` is the state from before the attack — an undefended region has already changed hands by now, so its previous owner is only known from there. */
  private narrateAttack(
    playerId: string,
    stateBefore: GameState,
    targetId: string,
    committedUnitIds: readonly string[],
    bySea: boolean,
  ): void {
    const captured = this.gameCoreStore.regions()[targetId]?.ownerId === playerId;
    const unitCount = committedUnitIds.length;
    this.aiStore.narrateAiAction(playerId, {
      kind: captured ? 'victory' : 'attack',
      message: `Attacked ${this.locationName(targetId)}${bySea ? ' from the sea' : ''} with ${unitCount} unit${unitCount === 1 ? '' : 's'}; ${
        captured ? 'captured it immediately' : 'combat is pending'
      }.`,
      targetOwnerIds: this.hostileOwnerIds(stateBefore, targetId, playerId),
      units: this.countUnits(committedUnitIds),
    });
  }

  /**
   * Rulebook "Attack Phase" step (combat resolution half): resolves every
   * region this player is attacking (rollCombat, then removeCasualty
   * whenever a casualty step is pending, choosing via
   * AiDecisionEngine.pickCasualtyUnit) until each is fully decided — the
   * same gate AdvancePhaseCommand already holds a human to, never bypassed.
   * Declared missiles are fired first, strongest one first.
   */
  private runAttackPhase(playerId: string): void {
    const state = this.gameCoreStore.state();
    if (state) {
      for (const regionId of this.rules.getContestedRegionIds(state, playerId, this.gameCoreStore.factions(), this.gameCoreStore.units())) {
        this.resolveCombatInRegion(playerId, regionId);
      }
    }
    this.advancePhase(playerId);
  }

  private resolveCombatInRegion(playerId: string, regionId: string): void {
    const unitCatalog = this.gameCoreStore.units();
    // Read before the first roll: afterwards the defenders may be dead and the region already ours.
    const stateBefore = this.gameCoreStore.state();
    const targetOwnerIds = stateBefore ? this.hostileOwnerIds(stateBefore, regionId, playerId) : [];
    const factions = this.gameCoreStore.factions();
    const isStandaloneStrike =
      stateBefore !== null &&
      this.rules.isStandaloneStrikePending(stateBefore, regionId, playerId, unitCatalog, factions);
    const defendersBefore = (stateBefore?.units ?? []).filter(
      (unit) => unit.regionId === regionId && unit.ownerId !== playerId && this.rules.isCombatParticipant(unit, unitCatalog),
    ).length;
    for (let step = 0; step < MAX_COMBAT_STEPS_PER_REGION; step += 1) {
      const state = this.gameCoreStore.state();
      if (!state) {
        return;
      }
      // The fight is over once either side has no units left AND there's no
      // pending combat step still to process. Unit count alone isn't enough:
      // combat is a SIMULTANEOUS exchange (RollCombatCommand), so a round
      // where both sides land a hit leaves the defender's casualty processed
      // first while the attacker's own pending casualty is still queued —
      // right after removing the last defender, defenders.length is already
      // 0 even though state.combats[regionId] is still very much alive
      // (step: 'attackerCasualty'), and stopping here would leave that
      // casualty un-applied (a unit that should have died survives) and the
      // stale combat entry dangling in state forever. state.combats[regionId]
      // being undefined is what actually means "nothing left to do" — it's
      // also true before the very first roll (RollCombatCommand creates the
      // entry lazily), which is why unit presence is checked too, so this
      // doesn't return instantly without ever rolling a single die.
      // Embarked land/support cargo is filtered out here too (not just in
      // RollCombatCommand) — it never fought, so it can never legally be the
      // casualty pickCasualtyUnit below chooses. Without this, "cheapest
      // unit dies first" would happily nominate a cheap embarked Infantry
      // riding on a naval battle's transport, RemoveCasualtyCommand would
      // reject it every single time (rejects non-participants), and this
      // loop would spin on the same rejected pick until MAX_COMBAT_STEPS_PER_REGION
      // gives up — leaving the battle permanently unresolved.
      const attackers = state.units.filter(
        (unit) => unit.regionId === regionId && unit.ownerId === playerId && this.rules.isCombatParticipant(unit, unitCatalog),
      );
      const defenders = state.units.filter(
        (unit) => unit.regionId === regionId && unit.ownerId !== playerId && this.rules.isCombatParticipant(unit, unitCatalog),
      );
      // A missile strike with no ground attack has no attackers in the region, yet still has to be fired.
      const isStrikePending = this.rules.isStandaloneStrikePending(state, regionId, playerId, unitCatalog, factions);
      if ((attackers.length === 0 || defenders.length === 0) && !state.combats[regionId] && !isStrikePending) {
        if (isStandaloneStrike) {
          this.narrateStrikeOutcome(playerId, regionId, defendersBefore - defenders.length, targetOwnerIds);
        } else {
          this.narrateCombatOutcome(playerId, regionId, state, targetOwnerIds);
        }
        return;
      }

      const combatStep = (
        state.combats[regionId] ??
        this.rules.createInitialCombat(state, regionId, playerId, unitCatalog, factions)
      ).step;
      switch (combatStep) {
        case 'submarineSurpriseRoll':
        case 'attackerRoll':
        case 'defenderRoll':
          this.combatStore.rollCombat(playerId, regionId);
          break;
        case 'submarineSurpriseCasualty':
        case 'missileCasualty':
        case 'defenderCasualty':
          this.combatStore.removeCasualty(playerId, regionId, this.decisionEngine.pickCasualtyUnit(defenders, unitCatalog, false));
          break;
        case 'attackerCasualty':
          this.combatStore.removeCasualty(playerId, regionId, this.decisionEngine.pickCasualtyUnit(attackers, unitCatalog, state.regions[regionId] !== undefined));
          break;
        case 'missileChoice': {
          const context = this.context(playerId);
          const missileId = context ? this.decisionEngine.pickMissile(context) : null;
          if (!missileId) {
            return;
          }
          this.combatStore.selectMissile(playerId, regionId, missileId);
          break;
        }
        case 'missileRoll':
          this.combatStore.fireMissile(playerId, regionId);
          break;
      }
    }
    // eslint-disable-next-line no-console
    console.error(
      `[AiTurnService] Combat in region "${regionId}" did not resolve within ${MAX_COMBAT_STEPS_PER_REGION} steps.`,
    );
  }

  /**
   * Regroups everything that did not fight: ships first (collecting idle
   * troops for an overseas landing next turn), then each land and air unit
   * goes where it protects or threatens the most (AiPositionBoard).
   */
  private runTacticalMoves(playerId: string): void {
    const ownShipIds = (this.gameCoreStore.state()?.units ?? [])
      .filter((unit) => unit.ownerId === playerId && this.gameCoreStore.units()[unit.unitId]?.category === 'naval')
      .map((unit) => unit.id);
    for (const shipId of ownShipIds) {
      const context = this.context(playerId);
      const ship = context?.state.units.find((unit) => unit.id === shipId);
      if (!context || !ship || ship.hasFoughtThisTurn || ship.movesRemaining <= 0) {
        continue;
      }
      if ((context.unitCatalog[ship.unitId]?.transportCapacity ?? 0) > 0) {
        const order = this.decisionEngine.planTransportOrder(context, ship);
        if (order) {
          this.executeTransportOrder(playerId, order);
        }
        continue;
      }
      const escortZoneId = this.decisionEngine.planEscort(context, ship);
      if (escortZoneId) {
        this.sail(playerId, shipId, escortZoneId);
      }
    }

    const context = this.context(playerId);
    for (const move of context ? this.decisionEngine.planTacticalMoves(context) : []) {
      this.movementStore.moveUnit(playerId, move.unitId, move.regionId);
    }
    this.advancePhase(playerId);
  }

  private executeTransportOrder(playerId: string, order: AiTransportOrder): void {
    for (const landing of order.landings) {
      this.movementStore.unloadUnit(playerId, landing.unitId, landing.regionId);
    }
    if (order.pickupZoneId) {
      this.sail(playerId, order.transportId, order.pickupZoneId);
    }
    for (const unitId of order.boardingUnitIds) {
      this.movementStore.loadUnit(playerId, unitId, order.transportId);
    }
    if (order.sailToZoneId) {
      this.sail(playerId, order.transportId, order.sailToZoneId);
    }
    const units = this.gameCoreStore.state()?.units ?? [];
    const ship = units.find((unit) => unit.id === order.transportId);
    const boarded = units.filter(
      (unit) => order.boardingUnitIds.includes(unit.id) && unit.transportedBy === order.transportId,
    );
    if (ship && boarded.length > 0) {
      this.aiStore.narrateAiAction(playerId, {
        kind: 'transport',
        message: `Loaded troops onto a transport, now in ${this.locationName(ship.regionId)}.`,
        units: this.countUnits(boarded.map((unit) => unit.unitId)),
      });
    }
  }

  /** Deploys the Reserve where it is needed most; whatever no factory has room for waits for the next turn. */
  private runPlaceNewUnits(playerId: string): void {
    const context = this.context(playerId);
    const deployments = new Map<string, Map<string, number>>();
    const deployedUnitIds: string[] = [];
    for (const { unitId, destinationId } of context ? this.decisionEngine.planPlacements(context) : []) {
      const unitsBefore = this.gameCoreStore.state()?.units.length ?? 0;
      this.movementStore.deployUnit(playerId, unitId, destinationId);
      if ((this.gameCoreStore.state()?.units.length ?? 0) > unitsBefore) {
        const byUnit = deployments.get(destinationId) ?? new Map<string, number>();
        byUnit.set(unitId, (byUnit.get(unitId) ?? 0) + 1);
        deployments.set(destinationId, byUnit);
        deployedUnitIds.push(unitId);
      }
    }

    if (deployedUnitIds.length > 0) {
      const details = [...deployments].flatMap(([destinationId, byUnit]) =>
        [...byUnit].map(
          ([unitId, quantity]) =>
            `${quantity}x ${this.gameCoreStore.units()[unitId]?.name ?? unitId} at ${this.locationName(destinationId)}`,
        ),
      );
      this.aiStore.narrateAiAction(playerId, {
        kind: 'deploy',
        message: `Placed reinforcements: ${details.join(', ')}.`,
        units: this.countUnits(deployedUnitIds),
      });
    }
    this.advancePhase(playerId);
  }

  private playerName(playerId: string): string {
    return this.gameCoreStore.state()?.players.find((player) => player.id === playerId)?.displayName ?? playerId;
  }

  private hostileOwnerIds(state: GameState, locationId: string, playerId: string): readonly string[] {
    return this.rules.getHostileOwnerIds(state, locationId, playerId, this.gameCoreStore.factions());
  }

  private locationName(locationId: string): string {
    const seaZone = this.gameCoreStore.seaZones()[locationId];
    return seaZone ? `Sea Zone ${seaZone.label}` : (this.gameCoreStore.regions()[locationId]?.name ?? locationId);
  }

  private countUnits(unitIds: readonly string[]): readonly AiActionUnits[] {
    const quantities = new Map<string, number>();
    for (const unitId of unitIds) {
      quantities.set(unitId, (quantities.get(unitId) ?? 0) + 1);
    }
    return [...quantities.entries()].map(([unitId, quantity]) => ({ unitId, quantity }));
  }

  private formatUnitPurchases(unitIds: readonly string[]): string {
    return this.countUnits(unitIds)
      .map(({ unitId, quantity }) => `${quantity}x ${this.gameCoreStore.units()[unitId]?.name ?? unitId}`)
      .join(', ');
  }

  private narrateFreeCyberResult(
    playerId: string,
    targetPlayerId: string,
    targetTreasuryBefore: number,
    source: string,
  ): void {
    const state = this.gameCoreStore.state();
    const targetTreasuryAfter =
      state?.players.find((candidate) => candidate.id === targetPlayerId)?.treasury ?? targetTreasuryBefore;
    const targetName = state?.players.find((candidate) => candidate.id === targetPlayerId)?.displayName ?? targetPlayerId;
    const stolen = targetTreasuryBefore - targetTreasuryAfter;
    const outcome = stolen > 0 ? `succeeded and stole ${stolen} treasury` : 'failed';
    this.aiStore.narrateAiAction(playerId, {
      kind: 'hack',
      message: `${source} cyber attack against ${targetName} ${outcome}.`,
      targetOwnerIds: [targetPlayerId],
    });
  }

  private narrateStrikeOutcome(
    playerId: string,
    regionId: string,
    destroyed: number,
    targetOwnerIds: readonly string[],
  ): void {
    const target = this.locationName(regionId);
    this.aiStore.narrateAiAction(playerId, {
      kind: 'missile',
      message:
        destroyed > 0
          ? `Missile strike on ${target} destroyed ${destroyed} unit${destroyed === 1 ? '' : 's'}.`
          : `Missile strike on ${target} destroyed nothing.`,
      targetOwnerIds,
    });
  }

  private narrateCombatOutcome(
    playerId: string,
    regionId: string,
    state: GameState,
    targetOwnerIds: readonly string[],
  ): void {
    const locationName = this.locationName(regionId);
    if (state.seaZones[regionId] !== undefined) {
      const enemyShipsRemain = state.units.some(
        (unit) =>
          unit.regionId === regionId &&
          unit.ownerId !== playerId &&
          this.rules.isCombatParticipant(unit, this.gameCoreStore.units()),
      );
      this.aiStore.narrateAiAction(playerId, {
        kind: enemyShipsRemain ? 'defeat' : 'victory',
        message: enemyShipsRemain
          ? `Attack in ${locationName} failed; the enemy fleet held its position.`
          : `Attack in ${locationName} succeeded; the enemy fleet was destroyed.`,
        targetOwnerIds,
      });
      return;
    }
    const captured = state.regions[regionId]?.ownerId === playerId;
    this.aiStore.narrateAiAction(playerId, {
      kind: captured ? 'victory' : 'defeat',
      message: captured
        ? `Attack on ${locationName} succeeded and the region was captured.`
        : `Attack on ${locationName} failed; the region was not captured.`,
      targetOwnerIds,
    });
  }
}
