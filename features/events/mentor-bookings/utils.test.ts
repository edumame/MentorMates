import { hasOpenMentorBookings } from "./utils";
import type { MentorAvailabilityWithBookings } from "@/lib/types/mentor-booking";

function makeSlot(
  overrides: Partial<MentorAvailabilityWithBookings> = {}
): MentorAvailabilityWithBookings {
  return {
    id: "slot-1",
    mentor_id: "mentor-1",
    event_id: "event-1",
    start_time: "2026-04-18T14:00:00.000Z",
    end_time: "2026-04-18T15:00:00.000Z",
    max_bookings: 1,
    created_at: "2026-04-18T12:00:00.000Z",
    booking_count: 0,
    participants: [],
    viewer_booking_id: null,
    mentor: null,
    ...overrides,
  };
}

describe("hasOpenMentorBookings", () => {
  const now = new Date("2026-04-18T13:00:00.000Z").getTime();

  it("returns true when a future slot still has capacity", () => {
    expect(hasOpenMentorBookings([makeSlot()], now)).toBe(true);
  });

  it("returns true when the viewer already has a booking", () => {
    expect(
      hasOpenMentorBookings(
        [
          makeSlot({
            booking_count: 1,
            max_bookings: 1,
            viewer_booking_id: "booking-1",
          }),
        ],
        now
      )
    ).toBe(true);
  });

  it("returns false when slots are full or already over", () => {
    expect(
      hasOpenMentorBookings(
        [
          makeSlot({
            booking_count: 1,
            max_bookings: 1,
          }),
          makeSlot({
            id: "slot-2",
            start_time: "2026-04-18T10:00:00.000Z",
            end_time: "2026-04-18T11:00:00.000Z",
          }),
        ],
        now
      )
    ).toBe(false);
  });
});

import {
  DEFAULT_SLOT_START_HOUR,
  defaultSlotWindow,
  formatSlotRange,
  resolveEventWindow,
  validateSlotTimes,
} from "./utils";

describe("validateSlotTimes", () => {
  const now = Date.parse("2026-11-08T12:00:00Z");
  const window = { start: "2026-11-09T09:00:00Z", end: "2026-11-10T18:00:00Z" };
  it.each([
    ["2026-11-09T10:00:00Z", "2026-11-09T11:00:00Z", null],
    ["2026-11-09T10:00:00Z", "2026-11-09T10:00:00Z", /after start/],
    ["2026-11-07T10:00:00Z", "2026-11-07T11:00:00Z", /past/],
    ["2026-11-09T09:00:00Z", "2026-11-09T18:00:00Z", /8 hours/],
    ["2026-11-20T10:00:00Z", "2026-11-20T11:00:00Z", /after the event/],
    ["nope", "2026-11-20T11:00:00Z", /Invalid/],
  ])("%s -> %s", (start, end, expected) => {
    const result = validateSlotTimes(start, end, window, now);
    if (expected === null) expect(result).toBeNull();
    else expect(result).toMatch(expected);
  });
  it("allows a slot within the 24h buffer before the window", () => {
    expect(validateSlotTimes("2026-11-08T18:00:00Z", "2026-11-08T19:00:00Z", window, now)).toBeNull();
  });
});

describe("defaultSlotWindow", () => {
  it("uses the next full hour when the event already started", () => {
    const { start, end } = defaultSlotWindow({ start: "2026-01-01T00:00:00Z", end: null }, new Date("2026-11-08T12:34:00Z"));
    expect(start.toISOString()).toBe("2026-11-08T13:00:00.000Z");
    expect(end.getTime() - start.getTime()).toBe(3600_000);
  });
  it("uses the event window start when it is later", () => {
    const { start } = defaultSlotWindow({ start: "2026-12-01T09:00:00Z", end: null }, new Date("2026-11-08T12:34:00Z"));
    expect(start.toISOString()).toBe("2026-12-01T09:00:00.000Z");
  });
});

describe("resolveEventWindow (M8)", () => {
  const localMidnight = (y: number, m: number, d: number) => new Date(y, m - 1, d);

  it("starts on the event date even when submissions opened earlier", () => {
    const window = resolveEventWindow({
      event_date: "2026-12-21",
      submission_time_start: "2026-12-01T00:00:00Z",
      submission_time_cutoff: "2026-12-23T18:00:00Z",
    });
    expect(window.start).toBe(localMidnight(2026, 12, 21).toISOString());
    expect(window.end).toBe("2026-12-23T18:00:00.000Z");
    const preferred = new Date(window.preferredStart!);
    expect(preferred.getHours()).toBe(DEFAULT_SLOT_START_HOUR);
    expect(preferred.getDate()).toBe(21);
  });

  it("prefers the kick-off time when submissions open during the event", () => {
    const kickoff = new Date(2026, 11, 21, 18, 0).toISOString();
    const window = resolveEventWindow({
      event_date: "2026-12-21",
      submission_time_start: kickoff,
      submission_time_cutoff: new Date(2026, 11, 22, 18, 0).toISOString(),
    });
    expect(window.preferredStart).toBe(kickoff);
  });

  it("is open-ended without a cutoff", () => {
    const window = resolveEventWindow({ event_date: "2026-12-21", submission_time_start: null, submission_time_cutoff: null });
    expect(window.start).toBe(localMidnight(2026, 12, 21).toISOString());
    expect(window.end).toBeNull();
  });

  it("never ends before the end of the event day (stale cutoff)", () => {
    const window = resolveEventWindow({
      event_date: "2026-12-21",
      submission_time_cutoff: "2026-12-01T00:00:00Z",
    });
    expect(window.end).toBe(localMidnight(2026, 12, 22).toISOString());
  });

  it("falls back to the submission window for rows without a usable event date", () => {
    for (const event_date of [null, undefined, "", "not a date"]) {
      expect(
        resolveEventWindow({
          event_date,
          submission_time_start: "2026-12-01T09:00:00Z",
          submission_time_cutoff: "2026-12-02T09:00:00Z",
        })
      ).toEqual({
        start: "2026-12-01T09:00:00.000Z",
        end: "2026-12-02T09:00:00.000Z",
        preferredStart: "2026-12-01T09:00:00.000Z",
      });
    }
  });

  it("accepts a full timestamp event date", () => {
    const window = resolveEventWindow({ event_date: "2026-12-21T15:00:00Z", submission_time_cutoff: "2026-12-22T15:00:00Z" });
    expect(window.start).toBe("2026-12-21T15:00:00.000Z");
    expect(window.preferredStart).toBe("2026-12-21T15:00:00.000Z");
  });

  it("is fully unknown for a missing event or no dates", () => {
    const unknown = { start: null, end: null, preferredStart: null };
    expect(resolveEventWindow(null)).toEqual(unknown);
    expect(resolveEventWindow({})).toEqual(unknown);
  });

  it("rejects today's slot for an event a week away and accepts one on the day", () => {
    const now = new Date(2026, 11, 14, 11, 30);
    const window = resolveEventWindow({
      event_date: "2026-12-21",
      submission_time_start: "2026-12-01T00:00:00Z",
      submission_time_cutoff: null,
    });
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
    expect(validateSlotTimes(at(14, 12), at(14, 13), window, now.getTime())).toMatch(/before the event/);
    expect(validateSlotTimes(at(21, 12), at(21, 13), window, now.getTime())).toBeNull();

    const suggested = defaultSlotWindow(window, now);
    expect(suggested.start.toISOString()).toBe(at(21, DEFAULT_SLOT_START_HOUR));
    expect(suggested.duringEvent).toBe(true);
    expect(validateSlotTimes(suggested.start.toISOString(), suggested.end.toISOString(), window, now.getTime())).toBeNull();
  });
});

describe("defaultSlotWindow duringEvent", () => {
  const window = { start: "2026-11-09T09:00:00Z", end: "2026-11-10T18:00:00Z" };
  it.each([
    ["before the event", "2026-11-01T12:34:00Z", "2026-11-09T09:00:00.000Z", true],
    ["mid-event", "2026-11-09T12:34:00Z", "2026-11-09T13:00:00.000Z", true],
    ["in the last hour", "2026-11-10T17:20:00Z", "2026-11-10T18:00:00.000Z", false],
    ["after the event", "2026-11-20T12:34:00Z", "2026-11-20T13:00:00.000Z", false],
  ])("%s", (_label, now, expectedStart, duringEvent) => {
    const suggested = defaultSlotWindow(window, new Date(now));
    expect(suggested.start.toISOString()).toBe(expectedStart);
    expect(suggested.duringEvent).toBe(duringEvent);
  });
  it("is false when the event has no dates", () => {
    expect(defaultSlotWindow({ start: null, end: null }, new Date("2026-11-08T12:34:00Z")).duringEvent).toBe(false);
  });
});

describe("formatSlotRange", () => {
  it("omits seconds, shows the date once and labels the time zone", () => {
    const text = formatSlotRange("2026-11-09T15:00:00Z", "2026-11-09T16:30:00Z", "UTC");
    expect(text).not.toMatch(/:00:00/);
    expect(text.match(/2026/g)).toHaveLength(1);
    expect(text).toMatch(/UTC$/);
  });
});
