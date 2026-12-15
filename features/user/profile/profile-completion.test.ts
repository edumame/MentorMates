import {
  getMissingProfileFieldLabels,
  getProfileCompletionChecklist,
  isProfileCompletionFieldRequired,
  loadProfileCompletionFields,
  profileNeedsCompletion,
} from "./profile-completion";

function client(profile: unknown, phones: unknown[], profileError: unknown = null) {
  const chain = (result: unknown) => {
    const self: Record<string, unknown> = new Proxy({}, {
      get(_t, prop) {
        if (prop === "then") return (resolve: (v: unknown) => unknown) => resolve(result);
        if (prop === "maybeSingle") return async () => result;
        return () => self;
      },
    });
    return self;
  };
  return {
    from: (table: string) =>
      table === "user_profiles"
        ? chain({ data: profile, error: profileError })
        : chain({ data: phones, error: null }),
  };
}

describe("loadProfileCompletionFields (MENT-019)", () => {
  const profile = { affiliation: "Uni", links: { linkedin: "https://linkedin.com/in/x" } };
  it("reads the phone number from user_phone_numbers", async () => {
    const fields = await loadProfileCompletionFields(client(profile, [{ phone_number: "+1 555" }]), "u1");
    expect(fields).toEqual({ ...profile, phone_number: "+1 555" });
    expect(profileNeedsCompletion(fields)).toBe(false);
  });
  it("does not ask for a phone number when none is saved (optional field)", async () => {
    const fields = await loadProfileCompletionFields(client(profile, []), "u1");
    expect(fields).toEqual({ ...profile, phone_number: null });
    expect(profileNeedsCompletion(fields)).toBe(false);
  });
  it("returns null when the profile cannot be read", async () => {
    expect(await loadProfileCompletionFields(client(null, [], { message: "x" }), "u1")).toBeNull();
  });
});

describe("profile completion rule", () => {
  it("is complete with only an affiliation: phone and LinkedIn are optional", () => {
    const fields = { affiliation: "State U", phone_number: null, links: null };
    expect(profileNeedsCompletion(fields)).toBe(false);
    expect(getMissingProfileFieldLabels(fields)).toEqual([]);
  });

  it.each([
    ["null profile", null],
    ["undefined profile", undefined],
    ["null affiliation", { affiliation: null }],
    ["blank affiliation", { affiliation: "   " }],
    [
      "phone and LinkedIn but no affiliation",
      { affiliation: "", phone_number: "+1 555", links: { linkedin: "https://linkedin.com/in/x" } },
    ],
  ])("needs completion for %s and names only the affiliation", (_name, fields) => {
    expect(profileNeedsCompletion(fields)).toBe(true);
    expect(getMissingProfileFieldLabels(fields)).toEqual(["school or company"]);
  });

  it("lists every tracked field with its required flag and state", () => {
    expect(
      getProfileCompletionChecklist({
        affiliation: "State U",
        phone_number: " ",
        links: { linkedin: "https://linkedin.com/in/x" },
      })
    ).toEqual([
      { key: "affiliation", label: "School / Company", required: true, isComplete: true },
      { key: "phone_number", label: "Phone number (private)", required: false, isComplete: false },
      { key: "linkedin", label: "LinkedIn URL", required: false, isComplete: true },
    ]);
  });

  it("exposes which fields are required for form labels", () => {
    expect(isProfileCompletionFieldRequired("affiliation")).toBe(true);
    expect(isProfileCompletionFieldRequired("phone_number")).toBe(false);
    expect(isProfileCompletionFieldRequired("linkedin")).toBe(false);
  });
});
