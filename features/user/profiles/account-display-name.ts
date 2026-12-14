"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/**
 * The name shown for the signed-in account (sidebar card, account menus).
 *
 * Single source of truth: user_profiles.display_name, the value the profile
 * page edits. Supabase auth user_metadata is only a fallback (it is written
 * once at sign-up / by the OAuth provider and never follows profile edits,
 * which is why the sidebar used to keep showing the old name).
 */

export interface AccountNameUser {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

const PROFILE_DISPLAY_NAME_EVENT = "mentormates:profile-display-name-changed";

interface ProfileDisplayNameChange {
  userId: string;
  displayName: string;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** Profile name, then auth metadata (full_name, name), then the email local part. */
export function resolveAccountDisplayName({
  profileDisplayName,
  user,
}: {
  profileDisplayName: string | null | undefined;
  user: Pick<AccountNameUser, "email" | "user_metadata"> | null | undefined;
}): string {
  return (
    nonEmptyString(profileDisplayName) ??
    nonEmptyString(user?.user_metadata?.full_name) ??
    nonEmptyString(user?.user_metadata?.name) ??
    nonEmptyString(user?.email?.split("@")[0]) ??
    ""
  );
}

/**
 * Call after a display name has been saved so every mounted account menu
 * updates without a reload. Blank names are ignored: the save paths never
 * persist one, so the stored name is unchanged.
 */
export function publishProfileDisplayName(userId: string, displayName: string) {
  const name = nonEmptyString(displayName);
  if (!userId || !name || typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ProfileDisplayNameChange>(PROFILE_DISPLAY_NAME_EVENT, {
      detail: { userId, displayName: name },
    })
  );
}

/**
 * The signed-in user's display name, read from their profile row and kept in
 * sync with saves announced through publishProfileDisplayName.
 */
export function useAccountDisplayName(
  user: AccountNameUser | null | undefined
): string {
  const userId = user?.id ?? null;
  // Keyed by user id so a previous account's name is never shown for the next.
  const [profileName, setProfileName] = useState<{
    userId: string;
    displayName: string | null;
  } | null>(null);

  useEffect(() => {
    if (!userId) {
      setProfileName(null);
      return;
    }
    let active = true;

    const load = async () => {
      try {
        const { data, error } = await supabase
          .from("user_profiles")
          .select("display_name")
          .eq("uid", userId)
          .maybeSingle();
        if (!active || error) return;
        // A save published while this read was in flight is newer; keep it.
        setProfileName((current) =>
          current?.userId === userId && current.displayName
            ? current
            : { userId, displayName: data?.display_name ?? null }
        );
      } catch {
        // Fall back to auth metadata / email; the name is not critical.
      }
    };
    void load();

    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<ProfileDisplayNameChange>).detail;
      // Only the signed-in user's own name; ignore edits to anyone else.
      if (detail?.userId !== userId) return;
      setProfileName({ userId, displayName: detail.displayName });
    };
    window.addEventListener(PROFILE_DISPLAY_NAME_EVENT, onChange);

    return () => {
      active = false;
      window.removeEventListener(PROFILE_DISPLAY_NAME_EVENT, onChange);
    };
  }, [userId]);

  return resolveAccountDisplayName({
    profileDisplayName:
      profileName?.userId === userId ? profileName.displayName : null,
    user,
  });
}
