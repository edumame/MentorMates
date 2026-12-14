import type { EffectiveSubmissionField } from "@/features/projects/utils/effectiveSubmission";
import { findPublishBlocker } from "./publishValidation";

const field = (
  key: string,
  label: string,
  required: boolean,
  field_type: EffectiveSubmissionField["field_type"] = "short_text"
) => ({
  key,
  label,
  required,
  field_type,
});

const fields = [
  field("project_name", "Project name", true),
  field("project_description", "Project Description", true, "long_text"),
  field("project_url", "Project URL", false, "url"),
  field("demo_links", "Demo links", true, "multi_url"),
];

const complete = {
  project_name: "Relief Map",
  project_description: "Maps relief routes.",
  project_url: "",
  demo_links: ["https://demo.example"],
};

describe("findPublishBlocker", () => {
  it("returns null when the name and every required field are filled", () => {
    expect(findPublishBlocker({ projectName: "Relief Map", fields, values: complete })).toBeNull();
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
    ["one character", "a"],
    ["one character padded", "  a  "],
    ["null", null],
    ["undefined", undefined],
  ])("blocks a %s project name", (_label, projectName) => {
    expect(findPublishBlocker({ projectName, fields, values: complete })).toEqual({
      title: "Invalid Project Name",
      description: "Project name must be at least 2 characters long.",
    });
  });

  it("accepts a two-character name", () => {
    expect(findPublishBlocker({ projectName: "ab", fields, values: complete })).toBeNull();
  });

  it("reports the name before any other missing field, so only one problem is shown", () => {
    expect(
      findPublishBlocker({ projectName: "", fields, values: { ...complete, project_description: "" } })?.title
    ).toBe("Invalid Project Name");
  });

  it("names the first missing required field in form order", () => {
    expect(
      findPublishBlocker({
        projectName: "Relief Map",
        fields,
        values: { ...complete, project_description: "  ", demo_links: [] },
      })
    ).toEqual({
      title: "Missing required answer",
      description: 'Please answer "Project Description" before publishing.',
    });
  });

  it("treats a required multi-value field with only blank rows as missing", () => {
    expect(
      findPublishBlocker({
        projectName: "Relief Map",
        fields,
        values: { ...complete, demo_links: ["", " "] },
      })?.description
    ).toBe('Please answer "Demo links" before publishing.');
  });

  it("ignores empty optional fields and events with no configured fields", () => {
    expect(findPublishBlocker({ projectName: "Relief Map", fields, values: complete })).toBeNull();
    expect(findPublishBlocker({ projectName: "Relief Map", fields: [], values: {} })).toBeNull();
  });
});
