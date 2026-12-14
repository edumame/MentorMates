import { z } from "zod";

/**
 * Track names (M7). A track must have a non-blank name to be saved, and every
 * screen that can still meet an unnamed track (legacy rows, an unsaved draft)
 * shows the same fallback label.
 */
export const UNNAMED_TRACK_LABEL = "Untitled Track";

export const TRACK_NAME_REQUIRED_MESSAGE = "Track name is required";

export function isBlankTrackName(name: string | null | undefined): boolean {
  return !name || name.trim() === "";
}

/**
 * The name to show for a track: the first non-blank candidate (e.g. a badge
 * label, then the name), else the shared fallback label.
 */
export function trackDisplayName(
  ...candidates: Array<string | null | undefined>
): string {
  for (const candidate of candidates) {
    if (!isBlankTrackName(candidate)) return (candidate as string).trim();
  }
  return UNNAMED_TRACK_LABEL;
}

/** Keys of the tracks that cannot be saved because their name is blank. */
export function findUnnamedTrackIds(
  tracks: Record<string, { name?: string | null }>
): string[] {
  return Object.entries(tracks)
    .filter(([, track]) => isBlankTrackName(track?.name))
    .map(([trackId]) => trackId);
}

/** User-facing save error for `count` unnamed tracks, or null when there are none. */
export function unnamedTracksError(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? "Give the unnamed track a name before saving."
    : `Give the ${count} unnamed tracks a name before saving.`;
}

/** API-side rule: trimmed and non-blank. */
export const trackNameSchema = z
  .string()
  .trim()
  .min(1, TRACK_NAME_REQUIRED_MESSAGE);
