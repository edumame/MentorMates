import {
  findMissingRequiredSubmissionField,
  type EffectiveSubmissionField,
  type SubmissionValue,
} from "@/features/projects/utils/effectiveSubmission";

export const MIN_PROJECT_NAME_LENGTH = 2;

export interface PublishBlocker {
  title: string;
  description: string;
}

/**
 * Required-field checks both submission forms run when "Publish project" is
 * clicked. They run before the "Submitting solo?" prompt so a user is never
 * asked about teammates for a form that cannot be published yet. Returns the
 * first problem to show (one toast), or null when the form can go ahead.
 */
export function findPublishBlocker({
  projectName,
  fields,
  values,
}: {
  projectName: string | null | undefined;
  fields: Pick<EffectiveSubmissionField, "key" | "label" | "field_type" | "required">[];
  values: Record<string, SubmissionValue>;
}): PublishBlocker | null {
  if ((projectName ?? "").trim().length < MIN_PROJECT_NAME_LENGTH) {
    return {
      title: "Invalid Project Name",
      description: `Project name must be at least ${MIN_PROJECT_NAME_LENGTH} characters long.`,
    };
  }

  const missingRequiredField = findMissingRequiredSubmissionField(fields, values);
  if (missingRequiredField) {
    return {
      title: "Missing required answer",
      description: `Please answer "${missingRequiredField.label}" before publishing.`,
    };
  }

  return null;
}
