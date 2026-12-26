/** False when nothing is stored, or the browser blocks storage. */
export function readStoredFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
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
