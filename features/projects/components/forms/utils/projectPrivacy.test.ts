import fs from "node:fs";
import path from "node:path";
import {
  getProjectPublishedToast,
  getProjectVisibilityDescription,
} from "./projectPrivacy";

describe("getProjectVisibilityDescription", () => {
  it("describes each visibility option", () => {
    expect(getProjectVisibilityDescription(true)).toBe(
      "Only members of your event can see it."
    );
    expect(getProjectVisibilityDescription(false)).toBe(
      "Anyone with the link can see it."
    );
  });

  it("does not mention an event when the private project has none", () => {
    expect(getProjectVisibilityDescription(true, false)).toBe(
      "It is private, so it is not visible to the public."
    );
    expect(getProjectVisibilityDescription(false, false)).toBe(
      "Anyone with the link can see it."
    );
  });
});

describe("getProjectPublishedToast", () => {
  const cases = [
    { isPrivate: true, hasEvent: true },
    { isPrivate: false, hasEvent: true },
    { isPrivate: true, hasEvent: false },
    { isPrivate: false, hasEvent: false },
  ];

  it.each(cases)(
    "never pairs 'published' with 'private' (%o)",
    (options) => {
      for (const intakeFormSubmitted of [false, true]) {
        const { title, description } = getProjectPublishedToast({
          ...options,
          intakeFormSubmitted,
        });
        const text = `${title} ${description}`.toLowerCase();
        expect(text.includes("published") && text.includes("private")).toBe(false);
        expect(text).not.toContain("now private");
      }
    }
  );

  it("says a private event project was submitted and who can see it", () => {
    expect(getProjectPublishedToast({ isPrivate: true, hasEvent: true })).toEqual({
      title: "Submitted to the event",
      description: "Only members of your event can see it.",
    });
  });

  it("says a public event project is visible to anyone with the link", () => {
    expect(getProjectPublishedToast({ isPrivate: false, hasEvent: true })).toEqual({
      title: "Submitted to the event",
      description: "Anyone with the link can see it.",
    });
  });

  it("does not claim an event submission without an event", () => {
    expect(getProjectPublishedToast({ isPrivate: false, hasEvent: false }).title).toBe(
      "Project saved"
    );
  });

  it("appends the intake form note", () => {
    expect(
      getProjectPublishedToast({ isPrivate: true, hasEvent: true, intakeFormSubmitted: true })
        .description
    ).toBe("Only members of your event can see it. Your intake form was submitted too.");
  });
});

describe("submission forms use the shared publish toast", () => {
  it.each([
    "features/projects/components/forms/NewProjectSubmissionFormSinglePage.tsx",
    "features/projects/components/forms/DraftProjectSubmissionFormSinglePage.tsx",
  ])("%s", (file) => {
    const source = fs.readFileSync(path.join(process.cwd(), file), "utf8");
    expect(source.match(/getProjectPublishedToast\(\{/g)).toHaveLength(2);
    expect(source).not.toContain('"Project published"');
    expect(source).not.toContain('"Project Successfully Shared!"');
    expect(source).not.toContain("getProjectVisibilityDescription");
  });
});
