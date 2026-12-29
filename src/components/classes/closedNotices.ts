/** Remembers per user, in this browser, which class notices were closed. */
const storageKey = (userId: string) => `closed_class_notices:${userId}`;

/** Empty when the storage is unavailable or holds something unexpected. */
export function readClosedNotices(userId: string): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? "[]");
    return Array.isArray(stored) ? stored.filter((key): key is string => typeof key === "string") : [];
  } catch {
    return [];
  }
}

export function saveClosedNotices(userId: string, keys: string[]) {
  try {
    if (keys.length === 0) localStorage.removeItem(storageKey(userId));
    else localStorage.setItem(storageKey(userId), JSON.stringify(keys));
  } catch {
    // Storage unavailable: the notice stays closed until the page is left.
  }
}
