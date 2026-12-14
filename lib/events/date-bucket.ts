import { parseEventDateLocal } from "@/lib/utils/date";

export type DateBucket =
  | "today"
  | "tomorrow"
  | "thisWeek"
  | "nextWeek"
  | "later"
  | "past";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_WEEK = 7;

/** Local midnight of the given date, as a timestamp. */
export function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Whole calendar days from `from` to `to` in local time. Rounded so a 23h or
 * 25h day around a daylight-saving change still counts as one day.
 */
function localDayDiff(from: Date, to: Date): number {
  return Math.round((startOfLocalDay(to) - startOfLocalDay(from)) / DAY_MS);
}

/**
 * Group an event date relative to `now`, using local calendar days.
 *
 * Weeks run Sunday to Saturday, matching the calendar on the events page.
 * - "today" / "tomorrow" win over the week buckets (on a Saturday, Sunday is
 *   "tomorrow", not "next week").
 * - "thisWeek" is the rest of the current calendar week after tomorrow.
 * - "nextWeek" is the following Sunday to Saturday.
 * - Unparseable dates fall into "later" so the event is still listed.
 */
export function bucketForEventDate(
  eventDate: string | null | undefined,
  now: Date = new Date()
): DateBucket {
  const parsed = parseEventDateLocal(eventDate);
  if (!parsed) return "later";

  const diff = localDayDiff(now, parsed);
  if (diff < 0) return "past";
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";

  // Days from today to this week's Saturday (0 when today is Saturday).
  const daysToEndOfWeek = DAYS_PER_WEEK - 1 - now.getDay();
  if (diff <= daysToEndOfWeek) return "thisWeek";
  if (diff <= daysToEndOfWeek + DAYS_PER_WEEK) return "nextWeek";
  return "later";
}
