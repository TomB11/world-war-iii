/** Marks the part of a draggable panel that moves it. */
export const DRAG_HANDLE_SELECTOR = '[data-drag-handle]';

/** How far one press of an arrow key moves a panel, in pixels. */
export const KEYBOARD_STEP_PX = 24;

export const ARROW_KEY_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-KEYBOARD_STEP_PX, 0],
  ArrowRight: [KEYBOARD_STEP_PX, 0],
  ArrowUp: [0, -KEYBOARD_STEP_PX],
  ArrowDown: [0, KEYBOARD_STEP_PX],
};
