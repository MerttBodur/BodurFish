/** Private windows can throw just by touching localStorage; null there. */
export function defaultStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
