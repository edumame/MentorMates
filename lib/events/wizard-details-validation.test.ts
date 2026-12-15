import {
  WIZARD_DETAILS_FIELD_ORDER,
  WIZARD_DETAILS_REQUIRED_FIELDS,
  firstInvalidWizardDetailsField,
  getWizardDetailsFieldErrors,
  isEventDateInPast,
  parseParticipantCapacity,
  validateWizardDetails,
  wizardDetailsErrorId,
  wizardDetailsFieldId,
  type WizardDetailsInput,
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

describe("getWizardDetailsFieldErrors", () => {
  it("returns no errors for a complete Details step", () => {
    expect(getWizardDetailsFieldErrors(valid)).toEqual({});
  });

  it("reports every missing required field at once", () => {
    expect(getWizardDetailsFieldErrors({ ...valid, event_name: "  ", event_date: "", location: " " })).toEqual({
      event_name: "Enter the event name.",
      event_date: "Choose the event date.",
      location: "Enter the event location.",
    });
  });

  it("reports problems on different fields together, unlike the one-at-a-time summary", () => {
    const event = {
      ...valid,
      location: "",
      event_date: "not-a-date",
      slug: "Bad Slug!",
      submission_time_start: "2027-02-10T10:00",
      submission_time_cutoff: "2027-02-01T10:00",
    };
    expect(getWizardDetailsFieldErrors(event)).toEqual({
      location: "Enter the event location.",
      event_date: "The event date is not a valid date.",
      slug: "URL slug can only use lowercase letters, numbers and single hyphens.",
      submission_time_cutoff: "Submissions must close after they open.",
    });
    expect(validateWizardDetails(event)?.message).toBe("Add the event location to continue.");
  });

  it("flags an over-long name on the name field", () => {
    expect(getWizardDetailsFieldErrors({ ...valid, event_name: "x".repeat(500) })).toEqual({
      event_name: expect.stringMatching(/^Event names can be at most \d+ characters\.$/),
    });
  });

  it("validates the slug after normalising it and leaves a blank slug alone", () => {
    expect(getWizardDetailsFieldErrors({ ...valid, slug: "Audit-Hack" })).toHaveProperty("slug");
    expect(getWizardDetailsFieldErrors({ ...valid, slug: "Audit-Hack" }, (slug) => slug.toLowerCase())).toEqual({});
    expect(getWizardDetailsFieldErrors({ ...valid, slug: "" })).toEqual({});
  });

  it("puts a submission-window error on the field that causes it", () => {
    expect(
      getWizardDetailsFieldErrors({ ...valid, submission_time_start: "garbage", submission_time_cutoff: "2027-02-01T10:00" }),
    ).toEqual({ submission_time_start: "Submission opening time is invalid." });
    expect(
      getWizardDetailsFieldErrors({ ...valid, submission_time_start: "2027-02-01T10:00", submission_time_cutoff: "garbage" }),
    ).toEqual({ submission_time_cutoff: "Submission closing time is invalid." });
    // Both wrong: the opening time is reported first, as in the summary.
    expect(
      getWizardDetailsFieldErrors({ ...valid, submission_time_start: "garbage", submission_time_cutoff: "garbage" }),
    ).toEqual({ submission_time_start: "Submission opening time is invalid." });
  });

  it("accepts a window with only one end, or none", () => {
    expect(getWizardDetailsFieldErrors({ ...valid, submission_time_start: "2027-02-01T10:00" })).toEqual({});
    expect(getWizardDetailsFieldErrors({ ...valid, submission_time_cutoff: "2027-02-01T10:00" })).toEqual({});
    expect(getWizardDetailsFieldErrors({ ...valid, submission_time_start: null, submission_time_cutoff: undefined })).toEqual({});
  });

  // The summary toast and the inline errors must never disagree about
  // whether the step is valid.
  it.each<[string, Partial<WizardDetailsInput>]>([
    ["valid", {}],
    ["missing name", { event_name: "" }],
    ["missing date", { event_date: "" }],
    ["missing location", { location: "" }],
    ["bad date", { event_date: "2027-13-45" }],
    ["long name", { event_name: "x".repeat(500) }],
    ["bad slug", { slug: "--" }],
    ["bad window", { submission_time_start: "2027-02-10T10:00", submission_time_cutoff: "2027-02-10T10:00" }],
  ])("agrees with validateWizardDetails: %s", (_label, overrides) => {
    const event = { ...valid, ...overrides };
    const hasFieldErrors = Object.keys(getWizardDetailsFieldErrors(event)).length > 0;
    expect(hasFieldErrors).toBe(validateWizardDetails(event) !== null);
  });
});

describe("firstInvalidWizardDetailsField", () => {
  it("is null when nothing is invalid", () => {
    expect(firstInvalidWizardDetailsField({})).toBeNull();
  });

  it("follows the order of the fields on the page, not the order errors were found", () => {
    expect(firstInvalidWizardDetailsField({ location: "x", event_date: "x" })).toBe("event_date");
    expect(firstInvalidWizardDetailsField({ location: "x", slug: "x", submission_time_cutoff: "x" })).toBe("slug");
    expect(firstInvalidWizardDetailsField({ location: "x", event_name: "x" })).toBe("event_name");
    expect(firstInvalidWizardDetailsField({ location: "x" })).toBe("location");
  });

  it("knows every validated field", () => {
    expect([...WIZARD_DETAILS_FIELD_ORDER].sort()).toEqual(Object.keys(valid).sort());
  });
});

describe("wizard details field metadata", () => {
  it("marks name, date and location as required", () => {
    expect([...WIZARD_DETAILS_REQUIRED_FIELDS].sort()).toEqual(["event_date", "event_name", "location"]);
  });

  it("derives stable, distinct DOM ids", () => {
    expect(wizardDetailsFieldId("event_name")).toBe("wizard-details-event-name");
    expect(wizardDetailsErrorId("submission_time_cutoff")).toBe("wizard-details-submission-time-cutoff-error");
    const ids = WIZARD_DETAILS_FIELD_ORDER.flatMap((field) => [wizardDetailsFieldId(field), wizardDetailsErrorId(field)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
