import {
  DISPLAY_NAME_MAX_LENGTH,
  getOnboardingDisplayNamePrefill,
  normalizeDisplayName,
} from "./display-name";

describe("normalizeDisplayName", () => {
  it("trims a valid name", () => {
    expect(normalizeDisplayName("  Ada Lovelace ")).toBe("Ada Lovelace");
  });

  it.each([
    ["empty", ""],
    ["whitespace", "   "],
    ["null", null],
    ["undefined", undefined],
    ["a number", 42],
    ["too long", "a".repeat(DISPLAY_NAME_MAX_LENGTH + 1)],
  ])("rejects %s", (_name, value) => {
    expect(normalizeDisplayName(value)).toBeNull();
  });

  it("accepts a name of exactly the maximum length", () => {
    const name = "a".repeat(DISPLAY_NAME_MAX_LENGTH);
    expect(normalizeDisplayName(name)).toBe(name);
  });
});

describe("getOnboardingDisplayNamePrefill", () => {
  const user = { email: "ada@example.com", user_metadata: {} };

  it("prefers the saved profile name", () => {
    expect(
      getOnboardingDisplayNamePrefill({
        profileDisplayName: " Ada L. ",
        user: { ...user, user_metadata: { full_name: "Ada Lovelace" } },
      })
    ).toBe("Ada L.");
  });

  it("skips a profile name that is only the email prefix and uses auth metadata", () => {
    expect(
      getOnboardingDisplayNamePrefill({
        profileDisplayName: "ada",
        user: { ...user, user_metadata: { full_name: "Ada Lovelace" } },
      })
    ).toBe("Ada Lovelace");
  });

  it("falls back from full_name to name", () => {
    expect(
      getOnboardingDisplayNamePrefill({
        profileDisplayName: null,
        user: { ...user, user_metadata: { full_name: " ", name: "Countess Ada" } },
      })
    ).toBe("Countess Ada");
  });

  it("is blank when the only known name is the email prefix (any casing)", () => {
    expect(
      getOnboardingDisplayNamePrefill({
        profileDisplayName: "ADA",
        user: { ...user, user_metadata: { name: "ada" } },
      })
    ).toBe("");
  });

  it.each([
    ["no user", { profileDisplayName: null, user: null }],
    ["no metadata", { profileDisplayName: undefined, user: { email: "ada@example.com" } }],
    ["non-string metadata", { profileDisplayName: "", user: { user_metadata: { full_name: 7 } } }],
  ])("is blank with %s", (_name, input) => {
    expect(getOnboardingDisplayNamePrefill(input)).toBe("");
  });

  it("keeps a profile name when the user has no email to compare against", () => {
    expect(
      getOnboardingDisplayNamePrefill({ profileDisplayName: "Ada", user: { email: null } })
    ).toBe("Ada");
  });
});
