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

/** Fields of the Details step that can carry an inline error. */
export type WizardDetailsField = keyof WizardDetailsInput;

/** One message per invalid field; a valid step is an empty object. */
export type WizardDetailsFieldErrors = Partial<Record<WizardDetailsField, string>>;

/** Fields the organizer must fill in. The rest are optional. */
export const WIZARD_DETAILS_REQUIRED_FIELDS: ReadonlySet<WizardDetailsField> = new Set<WizardDetailsField>([
  "event_name",
  "event_date",
  "location",
]);

/** Top-to-bottom order of the fields on the Basic Info section. */
export const WIZARD_DETAILS_FIELD_ORDER: readonly WizardDetailsField[] = [
  "event_name",
  "slug",
  "event_date",
  "submission_time_start",
  "submission_time_cutoff",
  "location",
];

/** DOM id of a field's input, shared by the editor and the focus logic. */
export function wizardDetailsFieldId(field: WizardDetailsField): string {
  return `wizard-details-${field.replace(/_/g, "-")}`;
}

/** DOM id of a field's inline error, referenced by aria-describedby. */
export function wizardDetailsErrorId(field: WizardDetailsField): string {
  return `${wizardDetailsFieldId(field)}-error`;
}

interface WizardDetailsIssue {
  field: WizardDetailsField;
  /** Set when the field is required and empty: the noun used in the summary. */
  missing?: string;
  /** Summary (toast) title and text. */
  title: string;
  message: string;
  /** Text shown under the field. */
  fieldMessage: string;
}

/**
 * Every problem on the Details step, in the order the summary reports them:
 * missing required fields first, then one check per field.
 */
function collectWizardDetailsIssues(
  event: WizardDetailsInput,
  normalizeSlug: (slug: string) => string,
): WizardDetailsIssue[] {
  const issues: WizardDetailsIssue[] = [];
  const missing = (field: WizardDetailsField, noun: string, fieldMessage: string) =>
    issues.push({ field, missing: noun, title: "Missing fields", message: fieldMessage, fieldMessage });

  if (!event.event_name.trim()) missing("event_name", "name", "Enter the event name.");
  if (!event.event_date) missing("event_date", "date", "Choose the event date.");
  if (!event.location?.trim()) missing("location", "location", "Enter the event location.");

  if (event.event_date && !parseEventDateLocal(event.event_date)) {
    const message = "The event date is not a valid date.";
    issues.push({ field: "event_date", title: "Check the date", message, fieldMessage: message });
  }

  if (event.event_name.trim().length > EVENT_NAME_MAX_LENGTH) {
    const message = `Event names can be at most ${EVENT_NAME_MAX_LENGTH} characters.`;
    issues.push({ field: "event_name", title: "Event name too long", message, fieldMessage: message });
  }

  const slug = normalizeSlug(event.slug);
  const slugError = slug ? getEventSlugError(slug) : null;
  if (slugError) {
    issues.push({ field: "slug", title: "Check the URL slug", message: slugError, fieldMessage: slugError });
  }

  const windowError = validateSubmissionWindow(
    event.submission_time_start,
    event.submission_time_cutoff,
  );
  if (windowError) {
    // The opening time is checked first, so an error that remains without
    // the closing time belongs to "Opens"; anything else belongs to "Closes".
    const startIsInvalid = validateSubmissionWindow(event.submission_time_start, null) !== null;
    issues.push({
      field: startIsInvalid ? "submission_time_start" : "submission_time_cutoff",
      title: "Check the submission window",
      message: windowError,
      fieldMessage: windowError,
    });
  }

  return issues;
}

/**
 * Inline errors for the Details step, keyed by field. Unlike
 * `validateWizardDetails`, which reports one problem at a time, this reports
 * every invalid field so they can all be highlighted at once.
 */
export function getWizardDetailsFieldErrors(
  event: WizardDetailsInput,
  normalizeSlug: (slug: string) => string = (slug) => slug,
): WizardDetailsFieldErrors {
  const errors: WizardDetailsFieldErrors = {};
  for (const issue of collectWizardDetailsIssues(event, normalizeSlug)) {
    // A field's first issue wins (e.g. "required" before "too long").
    errors[issue.field] ??= issue.fieldMessage;
  }
  return errors;
}

/** The first invalid field in page order, i.e. the one to focus. */
export function firstInvalidWizardDetailsField(
  errors: WizardDetailsFieldErrors,
): WizardDetailsField | null {
  return WIZARD_DETAILS_FIELD_ORDER.find((field) => errors[field] !== undefined) ?? null;
}

/**
 * The first problem on the Details step as a summary (toast), or null when the
 * step is valid. Derived from the same issues as the inline field errors.
 */
export function validateWizardDetails(
  event: WizardDetailsInput,
  normalizeSlug: (slug: string) => string = (slug) => slug,
): WizardDetailsError | null {
  const issues = collectWizardDetailsIssues(event, normalizeSlug);
  if (issues.length === 0) return null;

  const missing = issues.flatMap((issue) => (issue.missing ? [issue.missing] : []));
  if (missing.length > 0) {
    return {
      title: "Missing fields",
      message: `Add the event ${formatList(missing)} to continue.`,
    };
  }

  const [{ title, message }] = issues;
  return { title, message };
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
