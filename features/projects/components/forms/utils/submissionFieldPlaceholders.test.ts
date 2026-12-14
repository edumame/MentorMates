import { DEFAULT_SUBMISSION_FIELDS } from "@/components/events/submission";
import {
  LEGACY_PROJECT_NAME_PLACEHOLDER,
  PROJECT_DESCRIPTION_PLACEHOLDER,
  PROJECT_NAME_PLACEHOLDER,
  resolveSubmissionFieldPlaceholder,
} from "./submissionFieldPlaceholders";

const defaultField = (id: string) =>
  DEFAULT_SUBMISSION_FIELDS.find((field) => field.id === id)!;

describe("default submission field placeholders", () => {
  it("gives the project name a name placeholder, not the description text", () => {
    expect(defaultField("project_name").placeholder).toBe("Your project name");
    expect(defaultField("project_name").placeholder).not.toBe(LEGACY_PROJECT_NAME_PLACEHOLDER);
    expect(PROJECT_NAME_PLACEHOLDER).toBe(defaultField("project_name").placeholder);
  });

  it("gives the description a description placeholder", () => {
    expect(defaultField("project_description").placeholder).toMatch(/description/i);
    expect(PROJECT_DESCRIPTION_PLACEHOLDER).toBe(defaultField("project_description").placeholder);
  });
});

describe("resolveSubmissionFieldPlaceholder", () => {
  it.each([
    ["the legacy description-style text", LEGACY_PROJECT_NAME_PLACEHOLDER],
    ["the legacy text with stray whitespace", `  ${LEGACY_PROJECT_NAME_PLACEHOLDER} `],
    ["null", null],
    ["undefined", undefined],
    ["an empty string", ""],
    ["whitespace", "   "],
  ])("uses the name placeholder when the name field has %s", (_label, placeholder) => {
    expect(resolveSubmissionFieldPlaceholder({ key: "project_name", placeholder })).toBe(
      PROJECT_NAME_PLACEHOLDER
    );
  });

  it("keeps an organizer's own name placeholder", () => {
    expect(
      resolveSubmissionFieldPlaceholder({ key: "project_name", placeholder: "Team + project title" })
    ).toBe("Team + project title");
  });

  it("falls back to the description placeholder only when the description has none", () => {
    expect(resolveSubmissionFieldPlaceholder({ key: "project_description", placeholder: null })).toBe(
      PROJECT_DESCRIPTION_PLACEHOLDER
    );
    expect(
      resolveSubmissionFieldPlaceholder({ key: "project_description", placeholder: "What did you build?" })
    ).toBe("What did you build?");
  });

  it("leaves other fields alone, even if they use the legacy text", () => {
    expect(resolveSubmissionFieldPlaceholder({ key: "tagline", placeholder: null })).toBe("");
    expect(
      resolveSubmissionFieldPlaceholder({ key: "tagline", placeholder: LEGACY_PROJECT_NAME_PLACEHOLDER })
    ).toBe(LEGACY_PROJECT_NAME_PLACEHOLDER);
  });
});
