/**
 * Display name asked for in onboarding step 1 and saved to
 * user_profiles.display_name by POST /api/onboarding.
 */

/** Same limit as the profile page's display name field. */
export const DISPLAY_NAME_MAX_LENGTH = 100;

interface DisplayNamePrefillUser {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** Trimmed name, or null when it is blank or too long to save. */
export function normalizeDisplayName(value: unknown): string | null {
  const name = nonEmptyString(value);
  return name && name.length <= DISPLAY_NAME_MAX_LENGTH ? name : null;
}

/**
 * What to pre-fill the onboarding name field with: a name the user (or their
 * OAuth provider) actually gave, never the email prefix. ensureUserProfile
 * seeds display_name with the email's local part when nothing better exists;
 * pre-filling that would let people click through and keep showing up as
 * their email prefix, which is what this question is there to fix.
 */
export function getOnboardingDisplayNamePrefill({
  profileDisplayName,
  user,
}: {
  profileDisplayName: string | null | undefined;
  user: DisplayNamePrefillUser | null | undefined;
}): string {
  const emailPrefix = nonEmptyString(user?.email?.split("@")[0]);
  const candidates = [
    profileDisplayName,
    user?.user_metadata?.full_name,
    user?.user_metadata?.name,
  ];
  for (const candidate of candidates) {
    const name = normalizeDisplayName(candidate);
    if (name && name.toLowerCase() !== emailPrefix?.toLowerCase()) {
      return name;
    }
  }
  return "";
}
