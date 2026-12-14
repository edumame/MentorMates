import {
  TRACK_NAME_REQUIRED_MESSAGE,
  UNNAMED_TRACK_LABEL,
  findUnnamedTrackIds,
  isBlankTrackName,
  trackDisplayName,
  trackNameSchema,
  unnamedTracksError,
} from "./track-name";

describe("track names (M7)", () => {
  it.each([[""], ["   "], ["\t\n"], [null], [undefined]])("treats %p as blank", (name) => {
    expect(isBlankTrackName(name)).toBe(true);
  });

  it("treats a real name as not blank", () => {
    expect(isBlankTrackName(" AI ")).toBe(false);
  });

  it("shows one fallback label for every kind of missing name", () => {
    for (const name of ["", "  ", null, undefined]) {
      expect(trackDisplayName(name)).toBe(UNNAMED_TRACK_LABEL);
    }
    expect(trackDisplayName()).toBe(UNNAMED_TRACK_LABEL);
  });

  it("uses the first non-blank candidate, trimmed", () => {
    expect(trackDisplayName(" Best AI ")).toBe("Best AI");
    expect(trackDisplayName("", "Best AI")).toBe("Best AI");
    expect(trackDisplayName("Badge", "Best AI")).toBe("Badge");
    expect(trackDisplayName("  ", null, undefined)).toBe(UNNAMED_TRACK_LABEL);
  });

  it("finds the tracks that cannot be saved", () => {
    expect(
      findUnnamedTrackIds({
        a: { name: "Named" },
        b: { name: "" },
        c: { name: "   " },
        d: { name: null },
        e: {},
      })
    ).toEqual(["b", "c", "d", "e"]);
    expect(findUnnamedTrackIds({})).toEqual([]);
  });

  it("words the save error by count", () => {
    expect(unnamedTracksError(0)).toBeNull();
    expect(unnamedTracksError(1)).toBe("Give the unnamed track a name before saving.");
    expect(unnamedTracksError(3)).toBe("Give the 3 unnamed tracks a name before saving.");
  });

  it("validates and trims names on the API side", () => {
    expect(trackNameSchema.parse("  Best AI ")).toBe("Best AI");
    for (const name of ["", "   "]) {
      const result = trackNameSchema.safeParse(name);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toBe(TRACK_NAME_REQUIRED_MESSAGE);
      }
    }
  });
});
