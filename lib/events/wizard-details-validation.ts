import { EVENT_NAME_MAX_LENGTH, validateSubmissionWindow } from "@/lib/types/wizard";
import { getEventSlugError } from "@/lib/events/event-slug";
import { parseEventDateLocal } from "@/lib/utils/date";

/**
 * Create-event wizard, Details step. One set of rules for both leaving the
 * step ("Next" / jumping ahead in the breadcrumb) and saving or publishing.
 */
export interface WizardDetailsInput {
  event_name: string;
  event_date: string;
  location: string;
  slug: string;
  submission_time_start?: string | null;
  submission_time_cutoff?: string | null;
}

export interface WizardDetailsError {
  title: string;
  message: string;
}

export function validateWizardDetails(
  event: WizardDetailsInput,
  normalizeSlug: (slug: string) => string = (slug) => slug,
): WizardDetailsError | null {
  const missing = [
    !event.event_name.trim() && "name",
    !event.event_date && "date",
    !event.location?.trim() && "location",
  ].filter((part): part is string => Boolean(part));
  if (missing.length > 0) {
    return {
      title: "Missing fields",
      message: `Add the event ${formatList(missing)} to continue.`,
    };
  }

  if (!parseEventDateLocal(event.event_date)) {
    return { title: "Check the date", message: "The event date is not a valid date." };
  }

  if (event.event_name.trim().length > EVENT_NAME_MAX_LENGTH) {
    return {
      title: "Event name too long",
      message: `Event names can be at most ${EVENT_NAME_MAX_LENGTH} characters.`,
    };
  }

  const slug = normalizeSlug(event.slug);
  const slugError = slug ? getEventSlugError(slug) : null;
  if (slugError) return { title: "Check the URL slug", message: slugError };

  const windowError = validateSubmissionWindow(
    event.submission_time_start,
    event.submission_time_cutoff,
  );
  if (windowError) return { title: "Check the submission window", message: windowError };

  return null;
}

/**
 * True when a date-only value is before today in the viewer's time zone.
 * Past dates are allowed (organizers list events that already happened), so
 * this drives a warning, not an error.
 */
export function isEventDateInPast(eventDate: string | null | undefined, now: Date = new Date()): boolean {
  const date = parseEventDateLocal(eventDate);
  if (!date) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return date.getTime() < today.getTime();
}

/**
 * Participant cap typed into the wizard. Blank means unlimited; zero, negative
 * and non-numeric input is treated as blank rather than silently becoming 0,
 * which the API would also read as "unlimited".
 */
export function parseParticipantCapacity(raw: string): number | null {
  if (raw.trim() === "") return null;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value >= 1 ? value : null;
}

function formatList(parts: string[]): string {
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
