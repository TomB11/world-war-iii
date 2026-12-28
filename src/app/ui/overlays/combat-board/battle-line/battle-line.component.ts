import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { getOwnerFlagPath } from '../../../../core/utils/owner-flag.util';
import { CombatUnit } from '../../../../interfaces/combat-unit';
import { CombatDieRoll } from '../../../../models/region-combat.model';
import { UnitDefinition } from '../../../../models/unit.model';
import { ARMED_MISSILE_SLOT_ID, COMBAT_COLUMNS } from '../combat-board.constants';
import { CombatUnitSlotComponent } from '../combat-unit-slot/combat-unit-slot.component';

/**
 * One army on the combat board: its banner and its units, grouped into
 * columns by the number they hit on. The attacker's line is the defender's
 * mirrored, so both armies have their living units facing the enemy and
 * their losses behind them.
 */
@Component({
  selector: 'wwiii-battle-line',
  standalone: true,
  imports: [CombatUnitSlotComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './battle-line.component.html',
  styleUrl: './battle-line.component.scss',
  host: {
    '[class.battle-line--attacker]': "side() === 'attacker'",
    '[style.--side-color]': 'color()',
  },
})
export class BattleLineComponent {
  readonly side = input.required<'attacker' | 'defender'>();
  readonly name = input.required<string>();
  readonly ownerId = input<string | null>(null);
  readonly color = input.required<string>();
  readonly units = input.required<readonly CombatUnit[]>();
  readonly casualties = input.required<readonly CombatUnit[]>();
  readonly rolls = input.required<readonly CombatDieRoll[]>();
  readonly catalog = input.required<Readonly<Record<string, UnitDefinition>>>();
  /** Units the player may pick as this side's next casualty right now. */
  readonly selectableIds = input.required<ReadonlySet<string>>();
  /** Missile waiting to be rolled, shown among the attacker's units. */
  readonly armedMissileUnitId = input<string | null>(null);

  readonly unitClick = output<CombatUnit>();

  protected readonly armedSlotId = ARMED_MISSILE_SLOT_ID;
  protected readonly flagPath = computed(() => getOwnerFlagPath(this.ownerId()));
  protected readonly nonCombatantCount = computed(
    () => this.units().filter((unit) => this.hitValue(unit.unitId) <= 0).length,
  );
  protected readonly columns = computed(() =>
    COMBAT_COLUMNS.map((value) => {
      const missileId = this.armedMissileUnitId();
      return {
        value,
        units: this.units().filter((unit) => this.hitValue(unit.unitId) === value),
        casualties: this.casualties().filter((unit) => this.hitValue(unit.unitId) === value),
        missileId: missileId && this.hitValue(missileId) === value ? missileId : null,
      };
    }),
  );
  private readonly rollsByUnit = computed(() => new Map(this.rolls().map((roll) => [roll.instanceId, roll])));

  protected rollFor(instanceId: string): CombatDieRoll | null {
    return this.rollsByUnit().get(instanceId) ?? null;
  }

  protected unitTypeName(unitId: string): string {
    return this.catalog()[unitId]?.name ?? unitId;
  }

  private hitValue(unitId: string): number {
    const unit = this.catalog()[unitId];
    return (this.side() === 'attacker' ? unit?.attack : unit?.defense) ?? 0;
  }
}
