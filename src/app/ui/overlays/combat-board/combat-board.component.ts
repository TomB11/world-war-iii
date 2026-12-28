import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DEFENDER_CASUALTY_STEPS } from '../../../engine/constants/casualty-steps.constants';
import { GameCoreStore } from '../../../state/core/game-core.store';
import { CombatStore } from '../../../state/combat/combat.store';
import { UnitInstance } from '../../../models/unit-instance.model';
import { CombatCasualty, CombatDieRoll, CombatStep, MissileResult, RegionCombat } from '../../../models/region-combat.model';
import { BattlePoint, BattleShot } from '../../../interfaces/battle-fx';
import { CombatUnit } from '../../../interfaces/combat-unit';
import { getOwnerFlagPath } from '../../../core/utils/owner-flag.util';
import { prefersReducedMotion } from '../../../core/utils/reduced-motion.util';
import { AIRBORNE_INFANTRY_UNIT_ID } from '../../shared/unit-faction-icons';
import { BattleLineComponent } from './battle-line/battle-line.component';
import { BattleReportComponent } from './battle-report/battle-report.component';
import { DEFAULT_WEAPON, UNIT_WEAPONS } from './battlefield/battle-fx.constants';
import { BattlefieldComponent } from './battlefield/battlefield.component';
import { MissileResultComponent } from './missile-result/missile-result.component';
import {
  ARMED_MISSILE_SLOT_ID,
  AUTOMATIC_CASUALTY_MS,
  AUTOMATIC_MISSILE_CASUALTY_MS,
  FINAL_BLOW_MS,
  HOLD_MAX_RECHECKS,
  HOLD_RECHECK_MS,
  MISSILE_FLIGHT_MS,
  MISSILE_RESULT_MS,
  TUMBLE_DURATION_MS,
  VOLLEY_DURATION_MS,
  VOLLEY_SPREAD_MS,
} from './combat-board.constants';

/**
 * The Attack Phase "battle mat" (PROJECT_RULES.md sections 9-15): units are
 * grouped by their Attack/Defense value into columns 1-5, one d6 per unit
 * rolled a round at a time via the Roll button, and the losing side clicks
 * which of their own units to remove as each round's casualties; a defender no
 * person commands (AI, neutral, rebels) gives them up on its own. Combat is
 * a simultaneous exchange (section 10): both sides roll before either
 * side's casualties are removed, so a unit due to die this round still
 * shows its own roll first. Always fights to a wipeout — no retreat (future
 * work, see engine/commands/roll-combat.command.ts). If the attacker's
 * Rocket System or Destroyer declared a strike (section 15 — the launcher
 * itself stays wherever it was), the battle opens with a missile choice
 * before any of that, and ends with it when no own units attack there.
 *
 * Every command resolves instantly in the engine; `busy` only holds back what
 * the board shows until the matching shots have crossed the battlefield.
 */
@Component({
  selector: 'wwiii-combat-board',
  standalone: true,
  imports: [BattleLineComponent, BattleReportComponent, BattlefieldComponent, MissileResultComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './combat-board.component.html',
  styleUrl: './combat-board.component.scss',
})
export class CombatBoardComponent {
  protected readonly gameCoreStore = inject(GameCoreStore);
  protected readonly combatStore = inject(CombatStore);
  private readonly field = viewChild<ElementRef<HTMLElement>>('field');
  private readonly battlefield = viewChild(BattlefieldComponent);
  private timers: ReturnType<typeof setTimeout>[] = [];

  /** What is happening on the field right now, or null once the player may act again. */
  protected readonly busy = signal<string | null>(null);
  /** The strike whose dice are still up for reading; older ones disappear. */
  private readonly recentMissileResult = signal<MissileResult | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearTimers());
    // Another battle (or none) is open: nothing may carry over from the last one.
    effect(() => {
      this.combatStore.combatRegionId();
      untracked(() => {
        this.clearTimers();
        this.busy.set(null);
        this.recentMissileResult.set(null);
        // Read even while the board is closed, so the next battle in this region chooses its ground anew.
        this.isNaval();
      });
    });
    effect((onCleanup) => {
      const unitId = this.busy() || this.resolved() ? null : this.combatStore.automaticCasualtyId();
      if (unitId === null) {
        return;
      }
      const delayMs = this.step() === 'missileCasualty' ? AUTOMATIC_MISSILE_CASUALTY_MS : AUTOMATIC_CASUALTY_MS;
      const timer = setTimeout(() => this.removeCasualty(unitId), delayMs);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /**
   * Fought over open water: in a sea zone, or anywhere with only ships and aircraft involved.
   * Settled when the battle opens, so the ground never changes under it as units fall.
   */
  protected readonly isNaval = linkedSignal<{ regionId: string | null; overWater: boolean }, boolean>({
    source: () => ({ regionId: this.combatStore.combatRegionId(), overWater: this.isOverWater() }),
    computation: ({ regionId, overWater }, previous) =>
      previous && previous.source.regionId === regionId ? previous.value : overWater,
  });

  private isOverWater(): boolean {
    if (this.gameCoreStore.seaZones()[this.combatStore.combatRegionId() ?? '']) {
      return true;
    }
    const combat = this.combat();
    const fighters = [
      ...this.regionUnits(),
      ...(combat?.attackerCasualties ?? []),
      ...(combat?.defenderCasualties ?? []),
    ];
    return fighters.length > 0 && fighters.every(({ unitId }) => this.fightsOverWater(unitId));
  }

  /** Airborne Infantry counts as an air unit, but it fights on foot. */
  private fightsOverWater(unitId: string): boolean {
    const category = this.gameCoreStore.units()[unitId]?.category;
    return category === 'naval' || (category === 'air' && unitId !== AIRBORNE_INFANTRY_UNIT_ID);
  }

  /** The battle's location name — a Region for a land fight, or a SeaZone's label for a naval one (combatRegionId is a sea zone id there). */
  protected readonly regionLabel = computed(() => {
    const id = this.combatStore.combatRegionId();
    if (!id) {
      return '';
    }
    return this.gameCoreStore.regions()[id]?.name ?? `Sea Zone ${this.gameCoreStore.seaZones()[id]?.label ?? ''}`;
  });

  protected readonly attackerId = computed(() => this.gameCoreStore.activePlayer()?.id ?? null);
  protected readonly attackerName = computed(() => this.gameCoreStore.activePlayer()?.displayName ?? '');
  protected readonly defenderName = computed(
    () => this.gameCoreStore.factions()[this.defenderOwnerId() ?? '']?.name ?? 'Defender',
  );

  /** Faction colors driving the board's per-side accents (columns, badges, glow) — falls back to the generic theme colors if a side has no units yet. */
  protected readonly attackerColor = computed(
    () => this.gameCoreStore.factions()[this.attackerId() ?? '']?.color ?? '#4fb8e0',
  );
  protected readonly defenderColor = computed(
    () => this.gameCoreStore.factions()[this.defenderOwnerId() ?? '']?.color ?? '#b8433f',
  );

  protected readonly resolved = computed(() => this.combatStore.combatOutcomeMessage() !== null);
  /** Stays on the last known state once the battle is over, so losses and dice do not vanish behind the battle report. */
  private readonly combat = linkedSignal<{ active: RegionCombat | null; resolved: boolean }, RegionCombat | null>({
    source: () => ({ active: this.combatStore.activeCombat(), resolved: this.resolved() }),
    computation: ({ active, resolved }, previous) => (resolved && previous ? previous.value : active),
  });
  protected readonly attackerWon = computed(() => this.combatStore.combatOutcomeWon() === true);
  protected readonly outcomeTitle = computed(() => {
    switch (this.combatStore.standaloneStrikeOutcome()) {
      case 'hit':
        return 'Target hit';
      case 'miss':
        return 'Missile missed';
      case 'intercepted':
        return 'Intercepted';
      case null:
        return this.attackerWon() ? 'Victory' : 'Defeat';
    }
  });
  protected readonly outcomeFlagPath = computed(() => {
    if (!this.resolved()) {
      return null;
    }
    const winnerOwnerId = this.attackerWon() ? this.attackerId() : this.defenderOwnerId();
    return getOwnerFlagPath(winnerOwnerId);
  });
  protected readonly step = computed<CombatStep>(() => this.combat()?.step ?? 'attackerRoll');
  protected readonly round = computed(() => this.combat()?.round ?? 1);
  /** Units the side being hit still has to give up in the current step. */
  protected readonly casualtyCount = computed(() => {
    if (DEFENDER_CASUALTY_STEPS.includes(this.step())) {
      return this.combat()?.pendingDefenderCasualties ?? 0;
    }
    return this.step() === 'attackerCasualty' ? (this.combat()?.pendingAttackerCasualties ?? 0) : 0;
  });
  protected readonly prompt = computed(() => {
    const units = this.casualtyCount() === 1 ? '1 unit' : `${this.casualtyCount()} units`;
    const isAutomatic = this.combatStore.automaticCasualtyId() !== null;
    switch (this.step()) {
      case 'submarineSurpriseRoll':
        return 'Surprise attack: only submarines roll, and whatever they hit cannot return fire.';
      case 'submarineSurpriseCasualty':
        return `Surprise hit. The defender loses ${units} without returning fire${isAutomatic ? '.' : ': click a defending unit.'}`;
      case 'missileCasualty':
        return isAutomatic ? 'The missile destroys 1 defending unit.' : 'Choose the defending unit the missile destroys.';
      case 'defenderCasualty':
        return `The defender loses ${units}${isAutomatic ? '.' : ': click a defending unit.'}`;
      case 'attackerCasualty':
        return `The attacker loses ${units}: click an attacking unit.`;
      case 'defenderRoll':
        return 'The defender returns fire, one die per unit.';
      default:
        return 'The attacker fires, one die per unit.';
    }
  });
  protected readonly lastAttackerRolls = computed(() => this.combat()?.lastAttackerRolls ?? []);
  protected readonly lastDefenderRolls = computed(() => this.combat()?.lastDefenderRolls ?? []);

  protected readonly canRoll = computed(
    () =>
      !this.resolved() &&
      (this.step() === 'submarineSurpriseRoll' ||
        this.step() === 'attackerRoll' ||
        this.step() === 'defenderRoll'),
  );
  protected readonly rollLabel = computed(() => {
    if (this.step() === 'submarineSurpriseRoll') {
      return 'Roll surprise attack';
    }
    return this.step() === 'defenderRoll' ? 'Roll defender dice' : 'Roll attacker dice';
  });
  /** The units that may be clicked right now to give them up. */
  protected readonly selectableAttackerIds = computed<ReadonlySet<string>>(
    () =>
      new Set(
        !this.resolved() && !this.busy() && this.step() === 'attackerCasualty'
          ? this.attackerUnits().map(({ instanceId }) => instanceId)
          : [],
      ),
  );
  protected readonly selectableDefenderIds = computed<ReadonlySet<string>>(() =>
    this.resolved() || this.busy() ? new Set() : this.combatStore.selectableDefenderIds(),
  );

  protected readonly pendingMissileChoice = computed(() => !this.resolved() && this.step() === 'missileChoice');
  /** Declared strikes on this region still waiting to be fired — one missile each. */
  protected readonly missilesToFire = computed(
    () => this.gameCoreStore.state()?.missileDeclarations[this.combatStore.combatRegionId() ?? '']?.length ?? 0,
  );
  /**
   * The last strike's dice, only while they still matter: until its casualty
   * is chosen, or for a moment after it missed or was shot down. Then the board
   * goes back to the battle itself.
   */
  protected readonly visibleMissileResult = computed(() =>
    this.step() === 'missileCasualty' ? (this.combat()?.missileResult ?? null) : this.recentMissileResult(),
  );

  /** Set once a missile is armed (SelectMissileCommand) until it's rolled (FireMissileCommand) — the player picked which missile but hasn't rolled the die yet. */
  protected readonly pendingMissileRoll = computed(() => !this.resolved() && this.step() === 'missileRoll');
  protected readonly armedMissileUnitId = computed(() => this.combat()?.armedMissileUnitId ?? null);
  protected readonly armedMissileName = computed(() => {
    const unitId = this.armedMissileUnitId();
    return unitId ? this.missileName(unitId) : '';
  });
  /** The active player's Reserve missiles available to select, for the missile-choice buttons. */
  protected readonly reserveMissiles = computed<readonly { unitId: string; name: string; quantity: number }[]>(() => {
    const player = this.gameCoreStore.activePlayer();
    if (!player) {
      return [];
    }
    const catalog = this.gameCoreStore.units();
    return player.reserve
      .filter((entry) => entry.quantity > 0 && catalog[entry.unitId]?.category === 'missile')
      .map((entry) => ({ unitId: entry.unitId, name: catalog[entry.unitId]?.name ?? entry.unitId, quantity: entry.quantity }));
  });

  /** Units actually IN this battle — excludes embarked land/support cargo riding along on a transport in a naval fight (they never roll, see GameCoreStore.isCombatParticipant). */
  private readonly regionUnits = computed<readonly UnitInstance[]>(() => {
    const id = this.combatStore.combatRegionId();
    if (!id) {
      return [];
    }
    return (this.gameCoreStore.unitsByRegion()[id] ?? []).filter((unit) => this.gameCoreStore.isCombatParticipant(unit));
  });

  /** Remembered after the last defender falls, so the beaten side keeps its name and color. */
  protected readonly defenderOwnerId = linkedSignal<{ regionId: string | null; ownerId: string | null }, string | null>({
    source: () => ({
      regionId: this.combatStore.combatRegionId(),
      ownerId: this.regionUnits().find((unit) => this.isDefender(unit))?.ownerId ?? null,
    }),
    computation: ({ regionId, ownerId }, previous) =>
      ownerId ?? (previous?.source.regionId === regionId ? previous.value : null),
  });

  protected readonly attackerUnits = computed<readonly CombatUnit[]>(() => {
    const attackerId = this.attackerId();
    return this.regionUnits()
      .filter((unit) => unit.ownerId === attackerId)
      .map((unit) => this.toCombatUnit(unit));
  });

  protected readonly defenderUnits = computed<readonly CombatUnit[]>(() => {
    return this.regionUnits()
      .filter((unit) => this.isDefender(unit))
      .map((unit) => this.toCombatUnit(unit));
  });

  /** Casualties stay visible in their column's casualty slot for the rest of the battle instead of just vanishing. */
  protected readonly attackerCasualties = computed<readonly CombatUnit[]>(() => {
    const attackerId = this.attackerId();
    return (this.combat()?.attackerCasualties ?? []).map((casualty) =>
      this.toCombatUnitFromCasualty(casualty, attackerId),
    );
  });

  protected readonly defenderCasualties = computed<readonly CombatUnit[]>(() => {
    const defenderId = this.defenderOwnerId();
    return (this.combat()?.defenderCasualties ?? []).map((casualty) =>
      this.toCombatUnitFromCasualty(casualty, defenderId),
    );
  });

  /** A teammate's ship sharing the sea zone takes no part in the battle. */
  private isDefender(unit: UnitInstance): boolean {
    const attackerId = this.attackerId();
    return attackerId !== null && this.gameCoreStore.isHostileTo(unit.ownerId, attackerId);
  }

  protected roll(): void {
    const playerId = this.attackerId();
    const regionId = this.combatStore.combatRegionId();
    if (!playerId || !regionId || this.busy()) {
      return;
    }
    const isDefenderRoll = this.step() === 'defenderRoll';
    const rollsOf = isDefenderRoll ? this.lastDefenderRolls : this.lastAttackerRolls;
    const before = rollsOf();
    this.recentMissileResult.set(null);
    this.combatStore.rollCombat(playerId, regionId);
    const rolls = rollsOf();
    if (rolls !== before && !prefersReducedMotion()) {
      const targets = isDefenderRoll ? this.attackerUnits() : this.defenderUnits();
      this.hold(isDefenderRoll ? 'The defender returns fire' : 'The attacker opens fire', TUMBLE_DURATION_MS + VOLLEY_DURATION_MS);
      this.later(TUMBLE_DURATION_MS, () => this.fireVolley(rolls, targets));
    }
  }

  protected missileName(unitId: string): string {
    return this.gameCoreStore.units()[unitId]?.name ?? unitId;
  }

  protected selectMissile(missileUnitId: string): void {
    const playerId = this.attackerId();
    const regionId = this.combatStore.combatRegionId();
    if (playerId && regionId) {
      this.recentMissileResult.set(null);
      this.combatStore.selectMissile(playerId, regionId, missileUnitId);
    }
  }

  protected rollMissile(): void {
    const playerId = this.attackerId();
    const regionId = this.combatStore.combatRegionId();
    if (!playerId || !regionId || this.busy()) {
      return;
    }
    // The missile leaves its slot the moment it is fired, so its position has to be read first.
    const from = this.slotPoint(ARMED_MISSILE_SLOT_ID);
    this.combatStore.fireMissile(playerId, regionId);
    const result = this.combat()?.missileResult ?? this.combatStore.standaloneMissileResult();
    if (!result) {
      return;
    }
    this.hold('Missile away', MISSILE_FLIGHT_MS);
    this.launchMissile(from, result);
    this.recentMissileResult.set(result);
    this.later(MISSILE_FLIGHT_MS + MISSILE_RESULT_MS, () => {
      if (this.recentMissileResult() === result) {
        this.recentMissileResult.set(null);
      }
    });
  }

  protected removeCasualty(instanceId: string): void {
    const playerId = this.attackerId();
    const regionId = this.combatStore.combatRegionId();
    if (!playerId || !regionId || this.busy()) {
      return;
    }
    const unitId = this.regionUnits().find(({ id }) => id === instanceId)?.unitId;
    const at = this.slotPoint(instanceId);
    const side = this.step() === 'attackerCasualty' ? 'attackerCasualties' : 'defenderCasualties';
    this.recentMissileResult.set(null);
    this.combatStore.removeCasualty(playerId, regionId, instanceId);
    if (this.combatStore.combatRejectionReason() !== null) {
      return;
    }
    if (at && !prefersReducedMotion()) {
      this.battlefield()?.destroyAt(at);
    }
    if (this.resolved() && unitId) {
      // The engine drops a finished battle, so the last loss has to be added to the remembered one.
      this.combat.update((combat) => combat && { ...combat, [side]: [...combat[side], { instanceId, unitId }] });
      this.hold('The guns fall silent', FINAL_BLOW_MS);
    }
  }

  protected close(): void {
    this.combatStore.closeCombat();
  }

  /** The ground jolts under a heavy impact; small-arms fire is too light for that. */
  protected shakeField(radius: number): void {
    const strength = Math.min(7, radius / 8);
    if (strength < 2) {
      return;
    }
    this.field()?.nativeElement.animate(
      [
        { transform: 'none' },
        { transform: `translate(${strength}px, ${-strength / 2}px)` },
        { transform: `translate(${-strength}px, ${strength / 2}px)` },
        { transform: `translate(${strength / 2}px, ${strength / 3}px)` },
        { transform: 'none' },
      ],
      { duration: 260, easing: 'ease-out' },
    );
  }

  /** Every unit that rolled shoots: hits land on an enemy unit, misses plow up the ground in front of the enemy line. */
  private fireVolley(rolls: readonly CombatDieRoll[], targets: readonly CombatUnit[]): void {
    const targetPoints = targets.flatMap((unit) => this.slotPoint(unit.instanceId) ?? []);
    const shots = rolls.flatMap((roll, index): BattleShot[] => {
      const from = this.slotPoint(roll.instanceId);
      const target = targetPoints[Math.floor(Math.random() * targetPoints.length)];
      if (!from || !target) {
        return [];
      }
      return [
        {
          weapon: UNIT_WEAPONS[roll.unitId] ?? DEFAULT_WEAPON,
          from,
          to: roll.hit ? target : this.missPoint(from, target),
          hit: roll.hit,
          delayMs: (index / rolls.length) * VOLLEY_SPREAD_MS,
        },
      ];
    });
    this.battlefield()?.fire(shots);
  }

  private launchMissile(from: BattlePoint | null, result: MissileResult): void {
    const defenders = this.defenderUnits();
    const target = this.slotPoint(defenders[Math.floor(Math.random() * defenders.length)]?.instanceId ?? '');
    if (!from || !target || prefersReducedMotion()) {
      return;
    }
    const interceptor = defenders.find((unit) => this.gameCoreStore.units()[unit.unitId]?.category === 'support');
    const interceptedFrom = this.slotPoint(interceptor?.instanceId ?? '') ?? { x: target.x + 160, y: target.y + 60 };
    this.battlefield()?.fire([
      {
        weapon: 'missile',
        from,
        to: result.outcome === 'miss' ? this.missPoint(from, target) : target,
        hit: result.outcome !== 'miss',
        delayMs: 0,
        ...(result.outcome === 'intercepted' ? { interceptedFrom } : {}),
      },
    ]);
  }

  /** A spot in no man's land, short of the target and off to one side. */
  private missPoint(from: BattlePoint, target: BattlePoint): BattlePoint {
    const reach = 0.5 + Math.random() * 0.2;
    return {
      x: from.x + (target.x - from.x) * reach + (Math.random() - 0.5) * 150,
      y: from.y + (target.y - from.y) * reach,
    };
  }

  private slotPoint(slotId: string): BattlePoint | null {
    const slot = this.field()?.nativeElement.querySelector(`[data-slot="${CSS.escape(slotId)}"] > *`);
    return (slot && this.battlefield()?.pointOf(slot)) ?? null;
  }

  /** Shows `action` instead of the next step for as long as its animation runs. */
  private hold(action: string, durationMs: number): void {
    if (prefersReducedMotion()) {
      return;
    }
    this.busy.set(action);
    // On a slow machine the shots may still be in the air by then.
    const release = (triesLeft: number): void => {
      if (triesLeft > 0 && this.battlefield()?.isQuiet === false) {
        this.later(HOLD_RECHECK_MS, () => release(triesLeft - 1));
      } else {
        this.busy.set(null);
      }
    };
    this.later(durationMs, () => release(HOLD_MAX_RECHECKS));
  }

  private later(delayMs: number, action: () => void): void {
    this.timers.push(setTimeout(action, delayMs));
  }

  private clearTimers(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers = [];
  }

  private toCombatUnit(unit: UnitInstance): CombatUnit {
    return {
      instanceId: unit.id,
      unitId: unit.unitId,
      unitName: this.gameCoreStore.units()[unit.unitId]?.name ?? unit.unitId,
      ownerId: unit.ownerId,
      color: this.gameCoreStore.factions()[unit.ownerId]?.color ?? '#888888',
    };
  }

  private toCombatUnitFromCasualty(casualty: CombatCasualty, ownerId: string | null): CombatUnit {
    return {
      instanceId: casualty.instanceId,
      unitId: casualty.unitId,
      unitName: this.gameCoreStore.units()[casualty.unitId]?.name ?? casualty.unitId,
      ownerId,
      color: this.gameCoreStore.factions()[ownerId ?? '']?.color ?? '#888888',
    };
  }
}
