import { EventRole } from "@/lib/types";
import {
  getFeedbackInboxEmptyState,
  getGalleryEmptyState,
  resolveFeedbackInboxRole,
} from "./role-empty-states";

const NON_SUBMITTING = [EventRole.Judge, EventRole.Mentor, EventRole.Organizer, EventRole.Admin];
const tellsToSubmit = (text: string) => /submit a project|join (the|an) event/i.test(text);

describe("getGalleryEmptyState", () => {
  it.each([EventRole.Participant, null, undefined, "", "something-new"])(
    "keeps the participant copy and Submit action for %p",
    (role) => {
      expect(getGalleryEmptyState(role)).toEqual({
        title: "No project yet",
        description: "Join the event to submit a project or create a project directly.",
        action: { label: "Submit a project", href: "/projects/submit" },
      });
    }
  );

  it.each(NON_SUBMITTING)("never tells a %s to join or submit, and offers no Submit action", (role) => {
    const copy = getGalleryEmptyState(role);
    expect(copy.title).toBe("No projects have been submitted yet");
    expect(tellsToSubmit(`${copy.title} ${copy.description}`)).toBe(false);
    expect(copy.action).toBeUndefined();
  });

  it("describes what each role does with submissions", () => {
    expect(getGalleryEmptyState(EventRole.Judge).description).toMatch(/review and score/);
    expect(getGalleryEmptyState(EventRole.Mentor).description).toMatch(/give feedback/);
    expect(getGalleryEmptyState(EventRole.Organizer).description).toMatch(/your participants/);
  });
});

describe("resolveFeedbackInboxRole", () => {
  it.each([
    [[], EventRole.Participant],
    [[null, undefined, "unknown"], EventRole.Participant],
    [[EventRole.Participant], EventRole.Participant],
    // A participant anywhere can still submit and receive feedback.
    [[EventRole.Judge, EventRole.Participant, EventRole.Organizer], EventRole.Participant],
    [[EventRole.Judge], EventRole.Judge],
    [[EventRole.Mentor], EventRole.Mentor],
    [[EventRole.Organizer], EventRole.Organizer],
    [[EventRole.Admin], EventRole.Admin],
    [[EventRole.Organizer, EventRole.Judge], EventRole.Judge],
    [[EventRole.Admin, EventRole.Judge, EventRole.Mentor], EventRole.Mentor],
  ])("%p -> %s", (roles, expected) => {
    expect(resolveFeedbackInboxRole(roles)).toBe(expected);
  });
});

describe("getFeedbackInboxEmptyState", () => {
  it.each([[[]], [[EventRole.Participant]], [[EventRole.Participant, EventRole.Mentor]]])(
    "keeps the participant copy for %p",
    (roles) => {
      expect(getFeedbackInboxEmptyState(roles)).toEqual({
        title: "No feedback received yet",
        description:
          "Go join an event, submit a project and collect feedback from mentors and peers to improve your work!",
        action: { label: "Explore event", href: "/events" },
      });
    }
  );

  it.each(NON_SUBMITTING)("never tells a %s to join an event or submit a project", (role) => {
    const copy = getFeedbackInboxEmptyState([role]);
    expect(copy.title).toBe("No feedback received yet");
    expect(tellsToSubmit(copy.description)).toBe(false);
    expect(copy.action).toBeDefined();
  });

  it("points mentors at the feedback they have given and judges at their events", () => {
    expect(getFeedbackInboxEmptyState([EventRole.Mentor]).action).toEqual({
      label: "View feedback you've given",
      href: "/feedback/given",
    });
    expect(getFeedbackInboxEmptyState([EventRole.Judge])).toMatchObject({
      description: expect.stringMatching(/review and score/),
      action: { href: "/events" },
    });
  });
});
