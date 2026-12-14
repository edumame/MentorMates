import { DEFAULT_SUBMISSION_FIELDS } from "@/components/events/submission";

function defaultPlaceholder(fieldId: string, fallback: string): string {
  return (
    DEFAULT_SUBMISSION_FIELDS.find((field) => field.id === fieldId)?.placeholder ||
    fallback
  );
}

/** Single source of truth is the default field template for new events. */
export const PROJECT_NAME_PLACEHOLDER = defaultPlaceholder(
  "project_name",
  "Your project name"
);
export const PROJECT_DESCRIPTION_PLACEHOLDER = defaultPlaceholder(
  "project_description",
  "Describe your project"
);

/**
 * The project-name default used to carry this description-style text. Events
 * created before the fix have it stored on their own project_name field, so it
 * is swapped out when the field is rendered.
 */
export const LEGACY_PROJECT_NAME_PLACEHOLDER =
  "Short description shown in the preview card";

/**
 * Placeholder to show for a submission field. An organizer's own placeholder
 * always wins; the built-in name and description fields fall back to their
 * defaults when the event has none (or has the legacy name text).
 */
export function resolveSubmissionFieldPlaceholder(field: {
  key: string;
  placeholder?: string | null;
}): string {
  const configured = field.placeholder?.trim() ?? "";

  if (field.key === "project_name") {
    return !configured || configured === LEGACY_PROJECT_NAME_PLACEHOLDER
      ? PROJECT_NAME_PLACEHOLDER
      : configured;
  }
  if (field.key === "project_description") {
    return configured || PROJECT_DESCRIPTION_PLACEHOLDER;
  }
  return configured;
}
