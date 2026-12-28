import { PanelPosition } from '../../interfaces/panel-position';

/** Null when nothing usable is stored, or the browser blocks storage. */
export function readStoredPanelPosition(key: string): PanelPosition | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (typeof value !== 'object' || value === null || !('left' in value) || !('top' in value)) {
      return null;
    }
    const { left, top } = value;
    return typeof left === 'number' && typeof top === 'number' ? { left, top } : null;
  } catch {
    return null;
  }
}

/** Null forgets the position. Without storage it still applies until the panel is closed. */
export function storePanelPosition(key: string, position: PanelPosition | null): void {
  try {
    if (position) {
      localStorage.setItem(key, JSON.stringify(position));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Nothing to do: see above.
  }
}
