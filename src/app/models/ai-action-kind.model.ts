/** What sort of thing an AI faction did — picks the icon in the AI turn summary. */
export type AiActionKind =
  | 'purchase'
  | 'deploy'
  | 'treasury'
  | 'spending'
  | 'transport'
  | 'attack'
  | 'victory'
  | 'defeat'
  | 'missile'
  | 'hack'
  | 'influence'
  | 'sabotage';
