import { bucketForEventDate, startOfLocalDay } from "./date-bucket";

// Local-time constructors keep these tests independent of the runner's timezone.
const MONDAY = new Date(2026, 11, 14, 9, 30); // Mon Dec 14, 2026
const SATURDAY = new Date(2026, 11, 19, 23, 59); // Sat Dec 19, 2026
const SUNDAY = new Date(2026, 11, 20, 0, 0); // Sun Dec 20, 2026

describe("bucketForEventDate", () => {
  it.each([
    ["2026-12-13", "past"],
    ["2026-12-14", "today"],
    ["2026-12-15", "tomorrow"],
    ["2026-12-16", "thisWeek"],
    ["2026-12-19", "thisWeek"], // Saturday closes the current week
    ["2026-12-20", "nextWeek"], // Sunday opens next week
    ["2026-12-21", "nextWeek"], // same weekday next week (M14)
    ["2026-12-26", "nextWeek"],
    ["2026-12-27", "later"],
    ["2027-01-04", "later"],
  ])("on Monday Dec 14, %s is %s", (eventDate, expected) => {
    expect(bucketForEventDate(eventDate, MONDAY)).toBe(expected);
  });

  it("keeps tomorrow ahead of next week at the end of the week", () => {
    expect(bucketForEventDate("2026-12-19", SATURDAY)).toBe("today");
    expect(bucketForEventDate("2026-12-20", SATURDAY)).toBe("tomorrow");
    expect(bucketForEventDate("2026-12-21", SATURDAY)).toBe("nextWeek");
    expect(bucketForEventDate("2026-12-26", SATURDAY)).toBe("nextWeek");
    expect(bucketForEventDate("2026-12-27", SATURDAY)).toBe("later");
  });

  it("has an empty 'this week' on Friday, when only today and tomorrow remain", () => {
    const friday = new Date(2026, 11, 18, 12);
    expect(bucketForEventDate("2026-12-19", friday)).toBe("tomorrow");
    expect(bucketForEventDate("2026-12-20", friday)).toBe("nextWeek");
  });

  it("covers the full week from a Sunday", () => {
    expect(bucketForEventDate("2026-12-22", SUNDAY)).toBe("thisWeek");
    expect(bucketForEventDate("2026-12-26", SUNDAY)).toBe("thisWeek");
    expect(bucketForEventDate("2026-12-27", SUNDAY)).toBe("nextWeek");
    expect(bucketForEventDate("2027-01-02", SUNDAY)).toBe("nextWeek");
    expect(bucketForEventDate("2027-01-03", SUNDAY)).toBe("later");
  });

  it("ignores the time of day of both dates", () => {
    const lateMonday = new Date(2026, 11, 14, 23, 59, 59);
    expect(bucketForEventDate("2026-12-15", lateMonday)).toBe("tomorrow");
    const earlyEvent = new Date(2026, 11, 21, 0, 5).toISOString();
    expect(bucketForEventDate(earlyEvent, lateMonday)).toBe("nextWeek");
  });

  it("crosses month and year boundaries", () => {
    const wednesday = new Date(2026, 11, 30, 10); // Wed Dec 30, 2026
    expect(bucketForEventDate("2027-01-02", wednesday)).toBe("thisWeek");
    expect(bucketForEventDate("2027-01-03", wednesday)).toBe("nextWeek");
  });

  it.each([null, undefined, "", "not-a-date"])(
    "lists an event with the unusable date %p under later",
    (eventDate) => {
      expect(bucketForEventDate(eventDate, MONDAY)).toBe("later");
    }
  );
});

describe("startOfLocalDay", () => {
  it("returns local midnight of the same calendar day", () => {
    expect(startOfLocalDay(MONDAY)).toBe(new Date(2026, 11, 14).getTime());
  });
});
