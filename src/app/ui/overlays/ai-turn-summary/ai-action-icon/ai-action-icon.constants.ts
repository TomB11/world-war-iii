import { AiActionKind } from '../../../../models/ai-action-kind.model';

/** Stroke-only SVG path (24x24 viewBox) drawn for each kind of AI action. */
export const AI_ACTION_ICON_PATHS: Readonly<Record<AiActionKind, string>> = {
  /* shopping cart */
  purchase: 'M3 4h2.5L8 15h10l2-8H6.3M9.5 18a1.2 1.2 0 1 0 .01 0M16.5 18a1.2 1.2 0 1 0 .01 0',
  /* arrow landing in a tray */
  deploy: 'M12 3v11M7.5 9.5 12 14l4.5-4.5M4 15v5h16v-5',
  /* coin */
  treasury: 'M12 3a9 9 0 1 0 .01 0M15 9.2C14.5 8 13.4 7.5 12 7.5c-1.7 0-2.8.9-2.8 2.2 0 3 5.8 1.5 5.8 4.6 0 1.3-1.3 2.2-3 2.2-1.5 0-2.6-.6-3-1.8M12 5.8v12.4',
  /* heart */
  spending: 'M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20Z',
  /* ship */
  transport: 'M3 14h18l-2.5 5h-13ZM7 14V9h7l3 5M10 9V5',
  /* crosshair */
  attack: 'M12 5a7 7 0 1 0 .01 0M12 2v6M12 16v6M2 12h6M16 12h6',
  /* planted flag */
  victory: 'M6 21V3.5M6 4.5h13l-3.5 4 3.5 4H6',
  /* shield with a cross */
  defeat: 'M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6ZM9.5 9.5l5 5M14.5 9.5l-5 5',
  /* rocket */
  missile: 'M12 2.5c3 3 4 6 4 9V16H8v-4.5c0-3 1-6 4-9ZM8 12.5 5 17h3M16 12.5l3 4.5h-3M12 19v2.5',
  /* terminal */
  hack: 'M3 5h18v14H3ZM7 9l3 3-3 3M12.5 15H17',
  /* megaphone */
  influence: 'M4 10v4h3l8 4V6l-8 4ZM8 14.5V19h2.5v-3.2M18 9.5c1.3 1.4 1.3 3.6 0 5',
  /* warning triangle */
  sabotage: 'M12 4 3 20h18ZM12 10v4.5M12 17v.01',
};
