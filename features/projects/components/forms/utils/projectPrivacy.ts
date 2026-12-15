export interface ProjectPublishedToastOptions {
  /** The form's "Project visibility" choice: true = Private, false = Public. */
  isPrivate: boolean;
  /** Whether the project belongs to an event (publishing also submits it there). */
  hasEvent: boolean;
  /** Whether an event intake form was submitted along with the project. */
  intakeFormSubmitted?: boolean;
}

export interface ProjectPublishedToast {
  title: string;
  description: string;
}

/** Who can see a published project, for each "Project visibility" option. */
export function getProjectVisibilityDescription(
  isPrivate: boolean,
  hasEvent = true
): string {
  if (!isPrivate) return "Anyone with the link can see it.";
  return hasEvent
    ? "Only members of your event can see it."
    : "It is private, so it is not visible to the public.";
}

/**
 * The one success toast for publishing a project, shared by the new-project
 * and draft submission forms. The title says what happened ("submitted"), the
 * description says who can see it, so "published" and "private" never appear
 * together.
 */
export function getProjectPublishedToast({
  isPrivate,
  hasEvent,
  intakeFormSubmitted = false,
}: ProjectPublishedToastOptions): ProjectPublishedToast {
  const visibility = getProjectVisibilityDescription(isPrivate, hasEvent);
  return {
    title: hasEvent ? "Submitted to the event" : "Project saved",
    description: intakeFormSubmitted
      ? `${visibility} Your intake form was submitted too.`
      : visibility,
  };
}
