/**
 * Per-user, per-browser record of dismissed bell notifications.
 *
 * Event decisions have no server-side read state (feedback does:
 * feedback_read_status), so dismissal lives in localStorage. It is keyed by
 * user id so accounts sharing a browser never affect each other.
 */

const STORAGE_PREFIX = "mentormates:dismissed-notifications:";
const CHANGE_EVENT = "mentormates:dismissed-notifications-changed";
/** Oldest ids are dropped first; plenty for one account's event decisions. */
export const MAX_DISMISSED_NOTIFICATIONS = 200;

const storageKey = (userId: string) => `${STORAGE_PREFIX}${userId}`;

export function readDismissedNotificationIds(userId: string): string[] {
  if (!userId || typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey(userId)) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    // Unavailable storage (private mode) or a corrupted value: nothing dismissed.
    return [];
  }
}

export function dismissNotificationId(userId: string, notificationId: string): string[] {
  if (!userId || !notificationId || typeof window === "undefined") return [];
  const current = readDismissedNotificationIds(userId);
  if (current.includes(notificationId)) return current;
  const next = [...current, notificationId].slice(-MAX_DISMISSED_NOTIFICATIONS);
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    // Storage full or blocked: the dismissal still applies to mounted bells
    // through the event below, it just will not survive a reload.
  }
  window.dispatchEvent(
    new CustomEvent<{ userId: string; ids: string[] }>(CHANGE_EVENT, {
      detail: { userId, ids: next },
    })
  );
  return next;
}

/** Notifies when this user's dismissed ids change (every bell on the page). */
export function subscribeToDismissedNotifications(
  userId: string,
  onChange: (ids: string[]) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ userId: string; ids: string[] }>).detail;
    if (detail?.userId === userId) onChange(detail.ids);
  };
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}
