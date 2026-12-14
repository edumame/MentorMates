import {
  isEventDateInPast,
  parseParticipantCapacity,
  validateWizardDetails,
} from "./wizard-details-validation";

const valid = {
  event_name: "Audit Hack",
  event_date: "2027-02-15",
  location: "Online",
  slug: "audit-hack",
  submission_time_start: "",
  submission_time_cutoff: "",
};

describe("validateWizardDetails", () => {
  it("passes a complete Details step", () => {
    expect(validateWizardDetails(valid)).toBeNull();
  });

  it("lists every missing required field", () => {
    expect(validateWizardDetails({ ...valid, event_name: "  ", event_date: "", location: "" })).toEqual({
      title: "Missing fields",
      message: "Add the event name, date and location to continue.",
    });
    expect(validateWizardDetails({ ...valid, event_date: "" })?.message).toBe("Add the event date to continue.");
    expect(validateWizardDetails({ ...valid, event_name: "", location: " " })?.message).toBe(
      "Add the event name and location to continue.",
    );
  });

  it("rejects an unparseable date", () => {
    expect(validateWizardDetails({ ...valid, event_date: "not-a-date" })?.title).toBe("Check the date");
  });

  it("rejects an over-long name", () => {
    expect(validateWizardDetails({ ...valid, event_name: "x".repeat(500) })?.title).toBe("Event name too long");
  });

  it("validates the slug after normalising it", () => {
    const normalize = jest.fn((slug: string) => slug.toLowerCase());
    validateWizardDetails({ ...valid, slug: "Audit-Hack" }, normalize);
    expect(normalize).toHaveBeenCalledWith("Audit-Hack");
    expect(validateWizardDetails({ ...valid, slug: "" })).toBeNull();
  });

  it("rejects submissions that close before they open", () => {
    expect(
      validateWizardDetails({
        ...valid,
        submission_time_start: "2027-02-10T10:00",
        submission_time_cutoff: "2027-02-01T10:00",
      }),
    ).toEqual({ title: "Check the submission window", message: "Submissions must close after they open." });
  });

  it("allows a past event date (warned about separately)", () => {
    expect(validateWizardDetails({ ...valid, event_date: "2020-01-01" })).toBeNull();
  });
});

describe("isEventDateInPast", () => {
  const now = new Date(2026, 11, 14, 15, 30);

  it("is true only for days before today", () => {
    expect(isEventDateInPast("2020-01-01", now)).toBe(true);
    expect(isEventDateInPast("2026-12-13", now)).toBe(true);
    expect(isEventDateInPast("2026-12-14", now)).toBe(false);
    expect(isEventDateInPast("2026-12-15", now)).toBe(false);
  });

  it("is false for empty or invalid values", () => {
    expect(isEventDateInPast("", now)).toBe(false);
    expect(isEventDateInPast(null, now)).toBe(false);
    expect(isEventDateInPast("nope", now)).toBe(false);
  });
});

describe("parseParticipantCapacity", () => {
  it("reads positive whole numbers", () => {
    expect(parseParticipantCapacity("1")).toBe(1);
    expect(parseParticipantCapacity("250")).toBe(250);
    expect(parseParticipantCapacity("12.9")).toBe(12);
  });

  it("treats blank, zero, negative and junk as unlimited", () => {
    for (const raw of ["", "   ", "0", "-5", "abc"]) {
      expect(parseParticipantCapacity(raw)).toBeNull();
    }
  });
});
