import type { MentorAvailabilityWithBookings } from "@/lib/types/mentor-booking";
import { parseEventDateLocal } from "@/lib/utils/date";

export function hasOpenMentorBookings(
  slots: MentorAvailabilityWithBookings[],
  now = Date.now()
) {
  return slots.some((slot) => {
    const endsAt = new Date(slot.end_time).getTime();
    const hasCapacity = slot.booking_count < slot.max_bookings;

    return Boolean(slot.viewer_booking_id) || (endsAt > now && hasCapacity);
  });
}

// ---- Slot rules shared by the availability API and form (MENT-003) ----

export const MAX_SLOT_DURATION_MS = 8 * 60 * 60 * 1000;
/** Mentoring may start a little before submissions open and run past cutoff. */
export const EVENT_WINDOW_BUFFER_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_SLOT_DURATION_MS = 60 * 60 * 1000;

/** Local hour suggested on the event day when only a date (no time) is known. */
export const DEFAULT_SLOT_START_HOUR = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface EventWindow {
  start: string | null | undefined;
  end: string | null | undefined;
  /**
   * A sensible daytime instant inside the window to suggest in the form
   * (the window start may be midnight of a date-only event date).
   */
  preferredStart?: string | null;
}

/** The event columns the slot rules read; select exactly these. */
export const EVENT_WINDOW_COLUMNS =
  "event_date, submission_time_start, submission_time_cutoff";

export interface EventWindowSource {
  event_date?: string | null;
  submission_time_start?: string | null;
  submission_time_cutoff?: string | null;
}

function toTime(value: string | null | undefined): number {
  return value ? new Date(value).getTime() : NaN;
}

const toIso = (time: number) => (Number.isNaN(time) ? null : new Date(time).toISOString());

/**
 * When the event runs, for slot rules (M8).
 *
 * - Start: the event date (a date-only value is midnight in the runtime's time
 *   zone; EVENT_WINDOW_BUFFER_MS absorbs the server/viewer zone difference).
 *   Submissions often open days before the event, so `submission_time_start`
 *   is only the start for legacy rows without a usable event date.
 * - End: the later of the submission cutoff and the end of the event day.
 *   Without a cutoff the event has no known end, so the window is open-ended
 *   (we cannot tell a one-day event from a week-long one).
 */
export function resolveEventWindow(
  event: EventWindowSource | null | undefined
): EventWindow {
  const eventDay = parseEventDateLocal(event?.event_date)?.getTime() ?? NaN;
  const submissionStart = toTime(event?.submission_time_start);
  const cutoff = toTime(event?.submission_time_cutoff);
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(event?.event_date?.trim() ?? "");

  const start = Number.isNaN(eventDay) ? submissionStart : eventDay;
  let end = cutoff;
  if (!Number.isNaN(cutoff) && !Number.isNaN(eventDay)) {
    end = Math.max(cutoff, isDateOnly ? eventDay + DAY_MS : eventDay);
  }
  if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) end = NaN;

  // Prefer the real kick-off time when submissions open during the event;
  // otherwise a daytime hour on a date-only event day.
  let preferredStart = start;
  const submissionsOpenDuringEvent =
    !Number.isNaN(submissionStart) &&
    submissionStart >= start &&
    (Number.isNaN(end) || submissionStart < end);
  if (submissionsOpenDuringEvent) {
    preferredStart = submissionStart;
  } else if (isDateOnly && !Number.isNaN(eventDay)) {
    const daytime = new Date(eventDay);
    daytime.setHours(DEFAULT_SLOT_START_HOUR, 0, 0, 0);
    preferredStart = daytime.getTime();
  }

  return { start: toIso(start), end: toIso(end), preferredStart: toIso(preferredStart) };
}

/** Returns a user-facing error, or null when the slot is acceptable. */
export function validateSlotTimes(
  startIso: string,
  endIso: string,
  window: EventWindow,
  now = Date.now()
): string | null {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return "Invalid start or end time";
  if (end <= start) return "End time must be after start time";
  if (end <= now) return "This slot is already in the past";
  if (end - start > MAX_SLOT_DURATION_MS) {
    return "Slots can be at most 8 hours long. Add several shorter slots instead.";
  }
  const windowStart = toTime(window.start);
  const windowEnd = toTime(window.end);
  if (!Number.isNaN(windowStart) && start < windowStart - EVENT_WINDOW_BUFFER_MS) {
    return "This slot starts well before the event. Pick a time during the event.";
  }
  if (!Number.isNaN(windowEnd) && end > windowEnd + EVENT_WINDOW_BUFFER_MS) {
    return "This slot ends well after the event. Pick a time during the event.";
  }
  return null;
}

export interface SuggestedSlot {
  start: Date;
  end: Date;
  /** True only when the suggestion lies inside a known event window. */
  duringEvent: boolean;
}

/**
 * Suggested form default: a one-hour slot at the event's preferred start, or
 * at the next full hour once the event is under way. When the event is over
 * (or has no known dates) it falls back to the next full hour and reports
 * `duringEvent: false` so the form does not claim otherwise.
 */
export function defaultSlotWindow(
  window: EventWindow,
  now = new Date()
): SuggestedSlot {
  const nextHour = new Date(now);
  nextHour.setMinutes(0, 0, 0);
  nextHour.setHours(nextHour.getHours() + 1);

  const windowStart = toTime(window.start);
  const windowEnd = toTime(window.end);
  const preferred = toTime(window.preferredStart);
  const eventStart = Number.isNaN(preferred) ? windowStart : preferred;

  const startTime =
    !Number.isNaN(eventStart) && eventStart > nextHour.getTime()
      ? eventStart
      : nextHour.getTime();
  const endTime = startTime + DEFAULT_SLOT_DURATION_MS;
  const duringEvent =
    !Number.isNaN(windowStart) &&
    startTime >= windowStart &&
    (Number.isNaN(windowEnd) || endTime <= windowEnd);

  return { start: new Date(startTime), end: new Date(endTime), duringEvent };
}

const slotFormatter = (timeZone?: string) =>
  new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });

/**
 * "Nov 9, 2026, 3:00 PM – 4:00 PM PST": no seconds, date shown once when the
 * slot is within a day, and the viewer's time zone labelled (MENT-007).
 */
export function formatSlotRange(
  startIso: string,
  endIso: string,
  timeZone?: string
): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const formatter = slotFormatter(timeZone);
  const range =
    typeof formatter.formatRange === "function"
      ? formatter.formatRange(start, end)
      : `${formatter.format(start)} – ${formatter.format(end)}`;
  const zone =
    new Intl.DateTimeFormat(undefined, { timeZoneName: "short", timeZone })
      .formatToParts(start)
      .find((part) => part.type === "timeZoneName")?.value ?? "";
  return zone ? `${range} ${zone}` : range;
}
