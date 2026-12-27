import { SoloSetupOption } from '../../interfaces/solo-setup-option';
import { AiDifficulty, AiDoctrine } from '../../models/ai-config.model';

export const DOCTRINE_OPTIONS: readonly SoloSetupOption<AiDoctrine>[] = [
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

export const DIFFICULTY_OPTIONS: readonly SoloSetupOption<AiDifficulty>[] = [
  { id: 'easy', name: 'Easy', description: 'AI starts with -5 money and often misjudges its chances.' },
  { id: 'normal', name: 'Normal', description: 'Standard rules.' },
  { id: 'hard', name: 'Hard', description: 'AI gains +3 money each turn and rarely misjudges its chances.' },
  { id: 'nightmare', name: 'Nightmare', description: 'AI gains +5 money each turn and a free cyber attack every second turn, can sabotage factories, grows stronger through the Threat Track, and never misjudges its chances.' },
];
