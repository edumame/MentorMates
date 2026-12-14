import { findInvalidProjectLink } from "./link-validation";

describe("findInvalidProjectLink", () => {
  it("accepts http and https links", () => {
    expect(
      findInvalidProjectLink({
        projectUrl: "https://github.com/acme/app",
        videoUrl: " http://example.com/watch?v=1 ",
        extraProjectUrls: ["https://acme.dev"],
        extraVideoUrls: ["https://youtu.be/abc"],
      }),
    ).toBeNull();
  });

  it("ignores empty, blank and missing values", () => {
    expect(findInvalidProjectLink({})).toBeNull();
    expect(
      findInvalidProjectLink({ projectUrl: "", videoUrl: "   ", extraProjectUrls: [null, undefined, ""], extraVideoUrls: null }),
    ).toBeNull();
  });

  it.each([
    ["plain text", "not a url"],
    ["a bare domain", "example.com"],
    ["ftp", "ftp://bad"],
    ["javascript", "javascript:alert(1)"],
    ["data", "data:text/html,<b>x</b>"],
  ])("rejects %s as the project URL", (_name, value) => {
    expect(findInvalidProjectLink({ projectUrl: value })).toEqual({
      label: "Project URL",
      value,
      message: "Project URL must be a full web address starting with http:// or https://.",
    });
  });

  it("names the field that is wrong", () => {
    expect(findInvalidProjectLink({ projectUrl: "https://ok.dev", videoUrl: "ftp://bad" })?.label).toBe("Demo video link");
    expect(findInvalidProjectLink({ extraProjectUrls: ["https://ok.dev", "nope"] })?.label).toBe("Additional project link");
    expect(findInvalidProjectLink({ extraVideoUrls: ["nope"] })?.label).toBe("Additional video link");
  });

  it("reports the first invalid link when several are wrong", () => {
    expect(findInvalidProjectLink({ projectUrl: "nope", videoUrl: "also nope" })?.label).toBe("Project URL");
  });
});
