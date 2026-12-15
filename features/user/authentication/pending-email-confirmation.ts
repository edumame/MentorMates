/**
 * Hand-off from the sign-up form to the "Check your email" page: which address
 * the confirmation was sent to, and where its link should land (needed to
 * resend it). Kept in sessionStorage rather than the URL so the email address
 * never ends up in history, logs or referrers, and is gone when the tab closes.
 */

const STORAGE_KEY = "mentormates:pending-email-confirmation";

/**
 * Wait between confirmation emails. Matches Supabase's default per-address
 * interval, so the button is not offered while a resend would be rejected.
 */
export const RESEND_COOLDOWN_SECONDS = 60;

export interface PendingEmailConfirmation {
  email: string;
  /** The emailRedirectTo used at sign-up, reused when resending. */
  emailRedirectTo: string;
}

function getStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    // Storage can be blocked (privacy mode, embedded contexts).
    return null;
  }
}

export function savePendingEmailConfirmation(
  pending: PendingEmailConfirmation
): void {
  const email = pending.email.trim();
  if (!email) return;
  try {
    getStorage()?.setItem(
      STORAGE_KEY,
      JSON.stringify({ email, emailRedirectTo: pending.emailRedirectTo })
    );
  } catch {
    // Best effort: the confirmation page falls back to generic copy.
  }
}

export function readPendingEmailConfirmation(): PendingEmailConfirmation | null {
  try {
    const raw = getStorage()?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { email, emailRedirectTo } = parsed as Record<string, unknown>;
    if (typeof email !== "string" || email.trim() === "") return null;
    if (typeof emailRedirectTo !== "string" || emailRedirectTo === "") return null;
    return { email: email.trim(), emailRedirectTo };
  } catch {
    return null;
  }
}

export function clearPendingEmailConfirmation(): void {
  try {
    getStorage()?.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}
