import type { SupabaseClient } from "@supabase/supabase-js";
import { ApprovalStatus, EventRole } from "@/lib/types";
import { getInternalEventHref } from "@/lib/events/navigation";
import { getUserProjectIds } from "@/lib/projects/membership";
import { parseUtcTimestamp } from "@/lib/utils/parse-utc-timestamp";

/**
 * Bell notifications derived from existing data (no notifications table):
 *
 * - feedback_received: unread feedback (no feedback_read_status row for the
 *   caller) on a project the caller leads or is a teammate on.
 * - event_decision: an admin's approved / rejected decision on an event the
 *   caller owns or organizes.
 *
 * Privacy: every query runs on the caller's own Supabase client, so RLS
 * applies, and each one is additionally scoped to the caller (my_project_ids,
 * owner_id / user_event_roles.user_id, feedback_read_status.user_id). The
 * rejection reason is only readable through get_event_rejection_reasons(),
 * which returns it to the event's managers alone.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = SupabaseClient<any, any, any>;

export type DerivedNotificationKind = "feedback_received" | "event_decision";

export interface DerivedNotification {
  /** Stable across loads; event decisions are dismissed by this id. */
  id: string;
  kind: DerivedNotificationKind;
  title: string;
  body: string;
  href: string;
  /** ISO timestamp, or null when the time of the event is not readable. */
  createdAt: string | null;
  /** Only for event_decision. */
  decision?: ApprovalStatus.Approved | ApprovalStatus.Rejected;
  /**
   * Feedback clears itself once read on /feedback; event decisions have no
   * server-side read state, so the bell lets the user dismiss them.
   */
  dismissible: boolean;
}

/** Newest unread feedback items listed in the bell. */
export const MAX_FEEDBACK_NOTIFICATIONS = 20;
const FEEDBACK_HREF = "/feedback";

interface FeedbackRow {
  id: string;
  created_at: string | null;
  mentor_id: string | null;
  mentor_name: string | null;
  project_id: string | null;
}

function toIso(value: string | null | undefined): string | null {
  return parseUtcTimestamp(value)?.toISOString() ?? null;
}

export async function loadFeedbackNotifications(
  supabase: AnyClient,
  userId: string
): Promise<DerivedNotification[]> {
  const { ids: projectIds, error: projectsError } = await getUserProjectIds(supabase);
  if (projectsError || !projectIds) {
    throw new Error("Could not load the user's projects for feedback notifications");
  }
  if (projectIds.length === 0) return [];

  const { data: feedbackData, error: feedbackError } = await supabase
    .from("feedback")
    .select("id, created_at, mentor_id, mentor_name, project_id")
    .in("project_id", projectIds)
    .order("created_at", { ascending: false })
    .limit(MAX_FEEDBACK_NOTIFICATIONS);
  if (feedbackError) throw new Error("Could not load feedback for notifications");

  // Feedback the user wrote on their own team's project is not news to them.
  const received = ((feedbackData ?? []) as FeedbackRow[]).filter(
    (row) => row.mentor_id !== userId
  );
  if (received.length === 0) return [];

  const { data: readRows, error: readError } = await supabase
    .from("feedback_read_status")
    .select("feedback_id")
    .in("feedback_id", received.map((row) => row.id))
    .eq("user_id", userId);
  // Without the read state every item would look unread; show none rather
  // than nag about feedback the user may already have read.
  if (readError) throw new Error("Could not load feedback read status for notifications");

  const readIds = new Set(
    ((readRows ?? []) as Array<{ feedback_id: string }>).map((row) => row.feedback_id)
  );
  const unread = received.filter((row) => !readIds.has(row.id));
  if (unread.length === 0) return [];

  const unreadProjectIds = Array.from(
    new Set(unread.map((row) => row.project_id).filter((id): id is string => Boolean(id)))
  );
  // A missing name only degrades the title, so this error is not fatal.
  const { data: projectRows } = await supabase
    .from("projects")
    .select("id, project_name")
    .in("id", unreadProjectIds);
  const projectNames = new Map(
    ((projectRows ?? []) as Array<{ id: string; project_name: string | null }>).map(
      (project) => [project.id, project.project_name]
    )
  );

  return unread.map((row) => {
    const projectName = projectNames.get(row.project_id ?? "")?.trim();
    const mentorName = row.mentor_name?.trim();
    return {
      id: `feedback:${row.id}`,
      kind: "feedback_received" as const,
      title: projectName ? `New feedback on ${projectName}` : "New feedback on your project",
      body: `${mentorName || "A mentor"} left feedback for your team.`,
      href: FEEDBACK_HREF,
      createdAt: toIso(row.created_at),
      dismissible: false,
    };
  });
}

const DECIDED_STATUSES = [ApprovalStatus.Approved, ApprovalStatus.Rejected] as const;
const DECISION_EVENT_COLUMNS = "event_id, event_name, slug, approval_status, event_date";

interface DecisionEventRow {
  event_id: string;
  event_name: string | null;
  slug: string | null;
  approval_status: string | null;
  event_date: string | null;
}

/**
 * An approval stops being news once the event is over; a rejection stays
 * relevant until the organizer acts on it (or dismisses it). An unparseable
 * date keeps the notification rather than hiding a decision.
 */
function isPastEvent(eventDate: string | null, now: Date): boolean {
  if (!eventDate) return false;
  const time = new Date(eventDate).getTime();
  if (Number.isNaN(time)) return false;
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  // A day of slack so the event's own day counts as upcoming in any time zone.
  return time + ONE_DAY_MS < now.getTime();
}

export async function loadEventDecisionNotifications(
  supabase: AnyClient,
  userId: string,
  now: Date = new Date()
): Promise<DerivedNotification[]> {
  const [ownedResult, rolesResult] = await Promise.all([
    supabase
      .from("events")
      .select(DECISION_EVENT_COLUMNS)
      .eq("owner_id", userId)
      .in("approval_status", [...DECIDED_STATUSES]),
    supabase
      .from("user_event_roles")
      .select("event_id")
      .eq("user_id", userId)
      .eq("role", EventRole.Organizer),
  ]);
  if (ownedResult.error && rolesResult.error) {
    throw new Error("Could not load organized events for notifications");
  }

  const events = new Map<string, DecisionEventRow>();
  for (const event of (ownedResult.data ?? []) as DecisionEventRow[]) {
    events.set(event.event_id, event);
  }

  const organizedIds = Array.from(
    new Set(
      ((rolesResult.data ?? []) as Array<{ event_id: string }>)
        .map((row) => row.event_id)
        .filter((id) => !events.has(id))
    )
  );
  if (organizedIds.length > 0) {
    const { data: organizedEvents, error: organizedError } = await supabase
      .from("events")
      .select(DECISION_EVENT_COLUMNS)
      .in("event_id", organizedIds)
      .in("approval_status", [...DECIDED_STATUSES]);
    if (organizedError && ownedResult.error) {
      throw new Error("Could not load organized events for notifications");
    }
    for (const event of (organizedEvents ?? []) as DecisionEventRow[]) {
      events.set(event.event_id, event);
    }
  }

  const decided = Array.from(events.values()).filter(
    (event) =>
      event.approval_status === ApprovalStatus.Rejected ||
      (event.approval_status === ApprovalStatus.Approved &&
        !isPastEvent(event.event_date, now))
  );
  if (decided.length === 0) return [];

  const decidedIds = decided.map((event) => event.event_id);
  const rejectedIds = decided
    .filter((event) => event.approval_status === ApprovalStatus.Rejected)
    .map((event) => event.event_id);

  // Both lookups only enrich the notification, so their errors are not fatal.
  // event_approval_logs is readable by the event owner (and admins) only;
  // co-organizers simply get no decision time.
  const [logsResult, reasonsResult] = await Promise.all([
    supabase
      .from("event_approval_logs")
      .select("event_id, new_status, created_at")
      .in("event_id", decidedIds)
      .order("created_at", { ascending: false }),
    rejectedIds.length > 0
      ? supabase.rpc("get_event_rejection_reasons", { p_event_ids: rejectedIds })
      : Promise.resolve({ data: [], error: null }),
  ]);

  // Rows are newest first, so the first log per event is its latest decision.
  const latestLog = new Map<string, { new_status: string; created_at: string | null }>();
  for (const log of (logsResult.data ?? []) as Array<{
    event_id: string;
    new_status: string;
    created_at: string | null;
  }>) {
    if (!latestLog.has(log.event_id)) latestLog.set(log.event_id, log);
  }
  const reasons = new Map(
    ((reasonsResult.data ?? []) as Array<{ event_id: string; rejection_reason: string | null }>).map(
      (row) => [row.event_id, row.rejection_reason]
    )
  );

  return decided.map((event) => {
    const decision =
      event.approval_status === ApprovalStatus.Rejected
        ? ApprovalStatus.Rejected
        : ApprovalStatus.Approved;
    const log = latestLog.get(event.event_id);
    // Ignore a log that does not describe the current status (logging is
    // best-effort in the admin route, so it can lag behind the event row).
    const decidedAt = log && log.new_status === decision ? toIso(log.created_at) : null;
    const eventName = event.event_name?.trim() || "Your event";
    const reason = reasons.get(event.event_id)?.trim();

    return {
      // The decision time is part of the id so a second rejection after a
      // resubmission is a new notification, not a dismissed one.
      id: `event-decision:${event.event_id}:${decision}:${decidedAt ?? "undated"}`,
      kind: "event_decision" as const,
      decision,
      title:
        decision === ApprovalStatus.Approved
          ? `${eventName} was approved`
          : `${eventName} was not approved`,
      body:
        decision === ApprovalStatus.Approved
          ? "Your event passed review and is now publicly listed."
          : reason
            ? `Reason: ${reason}`
            : "Open your event to review it and resubmit.",
      href: getInternalEventHref(event),
      createdAt: decidedAt,
      dismissible: true,
    };
  });
}

/** Newest first; items without a readable time go last. */
export function sortNotifications(notifications: DerivedNotification[]): DerivedNotification[] {
  return [...notifications].sort((a, b) => {
    if (a.createdAt === b.createdAt) return 0;
    if (!a.createdAt) return 1;
    if (!b.createdAt) return -1;
    return a.createdAt < b.createdAt ? 1 : -1;
  });
}

/**
 * Both sources, independently: a failure in one (logged) never hides the
 * other, and never surfaces as an error in the bell.
 */
export async function loadDerivedNotifications(
  supabase: AnyClient,
  userId: string,
  now: Date = new Date()
): Promise<DerivedNotification[]> {
  const results = await Promise.allSettled([
    loadFeedbackNotifications(supabase, userId),
    loadEventDecisionNotifications(supabase, userId, now),
  ]);
  const notifications: DerivedNotification[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      notifications.push(...result.value);
    } else {
      console.error("Error loading notifications:", result.reason);
    }
  }
  return sortNotifications(notifications);
}
