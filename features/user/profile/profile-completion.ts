/**
 * Profile "completion" for UX (bell notification, avatar "!" badge, profile
 * edit checklist). This file is the single rule: consumers must not re-derive
 * it. Only the affiliation (School / Company) is required. Phone number and
 * LinkedIn are optional extras: they stay on the profile form, but leaving them
 * blank must not nag the user (the phone number also carries SMS consent, so it
 * cannot be a condition of a "complete" profile).
 * This is separate from onboarding questionnaire completion (`onboarding_metadata`).
 */

export interface ProfileCompletionFields {
  affiliation: string | null;
  phone_number?: string | null;
  links?: Record<string, string> | null;
}

export type ProfileCompletionFieldKey = "affiliation" | "phone_number" | "linkedin";

interface ProfileCompletionFieldRule {
  key: ProfileCompletionFieldKey;
  /** Label used in the profile edit checklist. */
  label: string;
  /** Label used in the "Add your ..." notification sentence. */
  notificationLabel: string;
  /** Only required fields decide whether the profile counts as complete. */
  required: boolean;
  isFilled: (fields: ProfileCompletionFields | null | undefined) => boolean;
}

function isFilledString(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim() !== "";
}

export const PROFILE_COMPLETION_FIELD_RULES: readonly ProfileCompletionFieldRule[] = [
  {
    key: "affiliation",
    label: "School / Company",
    notificationLabel: "school or company",
    required: true,
    isFilled: (fields) => isFilledString(fields?.affiliation),
  },
  {
    key: "phone_number",
    label: "Phone number (private)",
    notificationLabel: "phone number",
    required: false,
    isFilled: (fields) => isFilledString(fields?.phone_number),
  },
  {
    key: "linkedin",
    label: "LinkedIn URL",
    notificationLabel: "LinkedIn",
    required: false,
    isFilled: (fields) => isFilledString(fields?.links?.linkedin),
  },
];

export interface ProfileCompletionChecklistItem {
  key: ProfileCompletionFieldKey;
  label: string;
  required: boolean;
  isComplete: boolean;
}

/** Every tracked field with its current state, required fields first. */
export function getProfileCompletionChecklist(
  userProfile: ProfileCompletionFields | null | undefined
): ProfileCompletionChecklistItem[] {
  return PROFILE_COMPLETION_FIELD_RULES.map((rule) => ({
    key: rule.key,
    label: rule.label,
    required: rule.required,
    isComplete: rule.isFilled(userProfile),
  }));
}

export function isProfileCompletionFieldRequired(
  key: ProfileCompletionFieldKey
): boolean {
  return PROFILE_COMPLETION_FIELD_RULES.some(
    (rule) => rule.key === key && rule.required
  );
}

function getMissingRequiredRules(
  userProfile: ProfileCompletionFields | null | undefined
): ProfileCompletionFieldRule[] {
  return PROFILE_COMPLETION_FIELD_RULES.filter(
    (rule) => rule.required && !rule.isFilled(userProfile)
  );
}

export function profileNeedsCompletion(
  userProfile: ProfileCompletionFields | null | undefined
): boolean {
  return getMissingRequiredRules(userProfile).length > 0;
}

/** Notification labels of the required fields that are still blank. */
export function getMissingProfileFieldLabels(
  userProfile: ProfileCompletionFields | null | undefined
): string[] {
  return getMissingRequiredRules(userProfile).map(
    (rule) => rule.notificationLabel
  );
}

/**
 * Loads the fields the completion checklist tracks. Phone numbers live in
 * user_phone_numbers (own rows readable under RLS), not user_profiles
 * (MENT-019).
 */
export async function loadProfileCompletionFields(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (table: string) => any },
  userId: string
): Promise<ProfileCompletionFields | null> {
  const [profileResult, phoneResult] = await Promise.all([
    supabase
      .from("user_profiles")
      .select("affiliation, links")
      .eq("uid", userId)
      .maybeSingle(),
    supabase
      .from("user_phone_numbers")
      .select("phone_number")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  if (profileResult.error || !profileResult.data) return null;
  const phoneRows = (phoneResult.data ?? []) as Array<{ phone_number: string | null }>;
  return {
    affiliation: profileResult.data.affiliation ?? null,
    links: profileResult.data.links ?? null,
    phone_number: phoneRows[0]?.phone_number ?? null,
  };
}
