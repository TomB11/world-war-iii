import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AiDifficulty, AiDoctrine } from '../../models/ai-config.model';
import { SoloSetupStore } from '../../state/solo-setup/solo-setup.store';

interface DoctrineOption {
  readonly id: AiDoctrine;
  readonly name: string;
  readonly description: string;
}

interface DifficultyOption {
  readonly id: AiDifficulty;
  readonly name: string;
  readonly description: string;
}

const DOCTRINE_OPTIONS: readonly DoctrineOption[] = [
  {
    id: 'aggressor',
    name: 'Aggressor',
    description: 'Attacks more often and accepts a little more risk, but not losing battles.',
  },
  {
    id: 'fortress',
    name: 'Fortress',
    description: 'Keeps stronger garrisons and attacks only when it is fairly sure to win.',
  },
  {
    id: 'cyberState',
    name: 'Cyber State',
    description: 'Puts more into cyber operations and neutral influence without neglecting the front.',
  },
];

const DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  { id: 'easy', name: 'Easy', description: 'AI starts with -5 money and often misjudges its chances.' },
  { id: 'normal', name: 'Normal', description: 'Standard rules.' },
  { id: 'hard', name: 'Hard', description: 'AI gains +3 money each turn and rarely misjudges its chances.' },
  { id: 'nightmare', name: 'Nightmare', description: 'AI gains +5 money each turn and a free cyber attack every second turn, can sabotage factories, grows stronger through the Threat Track, and never misjudges its chances.' },
];

/**
 * Second half of Solo Command Mode's pre-game setup (app.routes.ts path
 * 'solo-setup', reached from ChooseSideComponent only for solo-ai mode):
 * pick an AI Doctrine and Difficulty for every faction the player did not
 * select for human control (including the whole opposing alliance).
 */
@Component({
  selector: 'wwiii-solo-setup',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './solo-setup.component.html',
  styleUrl: './solo-setup.component.scss',
})
export class SoloSetupComponent {
  private readonly router = inject(Router);
  private readonly soloSetup = inject(SoloSetupStore);

  protected readonly doctrines = DOCTRINE_OPTIONS;
  protected readonly difficulties = DIFFICULTY_OPTIONS;

  protected readonly selectedDoctrine = signal<AiDoctrine | null>(null);
  protected readonly selectedDifficulty = signal<AiDifficulty | null>(null);

  protected selectDoctrine(id: AiDoctrine): void {
    this.selectedDoctrine.set(id);
  }

  protected selectDifficulty(id: AiDifficulty): void {
    this.selectedDifficulty.set(id);
  }

  protected canContinue(): boolean {
    return this.selectedDoctrine() !== null && this.selectedDifficulty() !== null;
  }

  protected back(): void {
    void this.router.navigateByUrl('/choose-side');
  }

  protected continue(): void {
    const doctrine = this.selectedDoctrine();
    const difficulty = this.selectedDifficulty();
    const humanTeamId = this.soloSetup.humanTeamId();
    const humanFactionIds = this.soloSetup.humanFactionIds();
    if (!doctrine || !difficulty || !humanTeamId || humanFactionIds.length === 0) {
      return;
    }
    this.soloSetup.setSelection({ humanTeamId, humanFactionIds, doctrine, difficulty });
    void this.router.navigateByUrl('/game');
  }
}
