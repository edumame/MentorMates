import { EventRole } from "@/lib/types";

/**
 * Role-aware empty-state copy (M12). Judges, mentors and organizers do not
 * submit projects, so they must never be told to; all per-role copy lives
 * here instead of in conditionals at each call site.
 */

export interface EmptyStateAction {
  label: string;
  href: string;
}

export interface EmptyStateCopy {
  title: string;
  description: string;
  /** Omitted when the role has nothing to do from this screen. */
  action?: EmptyStateAction;
}

/** Roles with their own copy; everyone else gets the participant/visitor copy. */
type NonSubmittingRole = EventRole.Judge | EventRole.Mentor | EventRole.Organizer | EventRole.Admin;

function isNonSubmittingRole(role: string | null | undefined): role is NonSubmittingRole {
  return (
    role === EventRole.Judge ||
    role === EventRole.Mentor ||
    role === EventRole.Organizer ||
    role === EventRole.Admin
  );
}

// --- Event gallery -----------------------------------------------------------

/** Participants and visitors who have not joined: the original copy. */
const GALLERY_SUBMITTER_EMPTY_STATE: EmptyStateCopy = {
  title: "No project yet",
  description: "Join the event to submit a project or create a project directly.",
  action: { label: "Submit a project", href: "/projects/submit" },
};

const GALLERY_NO_SUBMISSIONS_TITLE = "No projects have been submitted yet";

const GALLERY_EMPTY_STATE_BY_ROLE: Record<NonSubmittingRole, EmptyStateCopy> = {
  [EventRole.Judge]: {
    title: GALLERY_NO_SUBMISSIONS_TITLE,
    description: "Projects will appear here for you to review and score once teams submit them.",
  },
  [EventRole.Mentor]: {
    title: GALLERY_NO_SUBMISSIONS_TITLE,
    description: "Projects will appear here for you to explore and give feedback on once teams submit them.",
  },
  [EventRole.Organizer]: {
    title: GALLERY_NO_SUBMISSIONS_TITLE,
    description: "Submissions from your participants will appear here as teams submit them.",
  },
  [EventRole.Admin]: {
    title: GALLERY_NO_SUBMISSIONS_TITLE,
    description: "Submissions from participants will appear here as teams submit them.",
  },
};

/**
 * @param role the role the viewer is acting in for this event (null/undefined
 *   for visitors and signed-out viewers; unknown values get the default copy).
 */
export function getGalleryEmptyState(role: string | null | undefined): EmptyStateCopy {
  return isNonSubmittingRole(role)
    ? GALLERY_EMPTY_STATE_BY_ROLE[role]
    : GALLERY_SUBMITTER_EMPTY_STATE;
}

// --- Feedback inbox ----------------------------------------------------------

const FEEDBACK_EMPTY_TITLE = "No feedback received yet";

/** Participants and users with no event role yet: the original copy. */
const FEEDBACK_PARTICIPANT_EMPTY_STATE: EmptyStateCopy = {
  title: FEEDBACK_EMPTY_TITLE,
  description:
    "Go join an event, submit a project and collect feedback from mentors and peers to improve your work!",
  action: { label: "Explore event", href: "/events" },
};

const FEEDBACK_EMPTY_STATE_BY_ROLE: Record<NonSubmittingRole, EmptyStateCopy> = {
  [EventRole.Mentor]: {
    title: FEEDBACK_EMPTY_TITLE,
    description:
      "This inbox shows feedback left on projects you are on the team for. As a mentor you give feedback rather than receive it - the feedback you have given is listed separately.",
    action: { label: "View feedback you've given", href: "/feedback/given" },
  },
  [EventRole.Judge]: {
    title: FEEDBACK_EMPTY_TITLE,
    description:
      "This inbox shows feedback left on projects you are on the team for. As a judge you review and score projects from your event's page.",
    action: { label: "Go to your events", href: "/events" },
  },
  [EventRole.Organizer]: {
    title: FEEDBACK_EMPTY_TITLE,
    description:
      "This inbox shows feedback left on projects you are on the team for. As an organizer you can follow your event's submissions and their feedback from the event's page.",
    action: { label: "Go to your events", href: "/events" },
  },
  [EventRole.Admin]: {
    title: FEEDBACK_EMPTY_TITLE,
    description:
      "This inbox shows feedback left on projects you are on the team for. As an admin you can follow submissions and their feedback from each event's page.",
    action: { label: "Go to events", href: "/events" },
  },
};

/**
 * The Feedback page is not tied to one event, so pick one role from all of the
 * user's event roles. A participant role anywhere (or no role at all) keeps the
 * participant copy, since that user can still submit a project and receive
 * feedback; otherwise the role that works with feedback most directly wins.
 */
const FEEDBACK_ROLE_PRIORITY: NonSubmittingRole[] = [
  EventRole.Mentor,
  EventRole.Judge,
  EventRole.Organizer,
  EventRole.Admin,
];

export function resolveFeedbackInboxRole(
  roles: ReadonlyArray<string | null | undefined>
): EventRole {
  if (roles.includes(EventRole.Participant)) return EventRole.Participant;
  return FEEDBACK_ROLE_PRIORITY.find((role) => roles.includes(role)) ?? EventRole.Participant;
}

export function getFeedbackInboxEmptyState(
  roles: ReadonlyArray<string | null | undefined>
): EmptyStateCopy {
  const role = resolveFeedbackInboxRole(roles);
  return isNonSubmittingRole(role)
    ? FEEDBACK_EMPTY_STATE_BY_ROLE[role]
    : FEEDBACK_PARTICIPANT_EMPTY_STATE;
}
