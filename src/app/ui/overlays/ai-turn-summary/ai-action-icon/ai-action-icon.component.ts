import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AiActionKind } from '../../../../models/ai-action-kind.model';
import { AI_ACTION_ICON_PATHS } from './ai-action-icon.constants';

/** The round icon in front of each AI turn summary line, showing what kind of action it was. */
@Component({
  selector: 'wwiii-ai-action-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ai-action-icon.component.html',
  styleUrl: './ai-action-icon.component.scss',
  host: {
    '[attr.data-kind]': 'kind()',
  },
})
export class AiActionIconComponent {
  readonly kind = input.required<AiActionKind>();

  protected readonly path = computed(() => AI_ACTION_ICON_PATHS[this.kind()]);
}
