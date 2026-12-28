/** False when nothing is stored, or the browser blocks storage. */
export function readStoredFlag(key: string): boolean {
  return readStoredChoice(key) ?? false;
}

/** Null when the player has not chosen yet, or the browser blocks storage. */
export function readStoredChoice(key: string): boolean | null {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? null : stored === 'true';
  } catch {
    return null;
  }
}

/** Without storage the choice still applies until the page is reloaded. */
export function storeFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Nothing to do: see above.
  }
}
