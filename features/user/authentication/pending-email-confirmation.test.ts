import {
  clearPendingEmailConfirmation,
  readPendingEmailConfirmation,
  savePendingEmailConfirmation,
} from "./pending-email-confirmation";

const KEY = "mentormates:pending-email-confirmation";
const pending = {
  email: "dev@local.test",
  emailRedirectTo: "http://localhost/auth/callback?returnUrl=%2F",
};

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("pending email confirmation", () => {
  it("round-trips the address and redirect, trimming the email", () => {
    savePendingEmailConfirmation({ ...pending, email: "  dev@local.test " });
    expect(readPendingEmailConfirmation()).toEqual(pending);
  });

  it("returns null when nothing was saved", () => {
    expect(readPendingEmailConfirmation()).toBeNull();
  });

  it("does not save a blank email", () => {
    savePendingEmailConfirmation({ ...pending, email: "   " });
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it.each([
    ["invalid JSON", "{not json"],
    ["a non-object", JSON.stringify("dev@local.test")],
    ["null", "null"],
    ["a missing email", JSON.stringify({ emailRedirectTo: pending.emailRedirectTo })],
    ["a blank email", JSON.stringify({ ...pending, email: " " })],
    ["a non-string email", JSON.stringify({ ...pending, email: 42 })],
    ["a missing redirect", JSON.stringify({ email: pending.email })],
  ])("ignores %s in storage", (_name, raw) => {
    window.sessionStorage.setItem(KEY, raw);
    expect(readPendingEmailConfirmation()).toBeNull();
  });

  it("clears the saved value", () => {
    savePendingEmailConfirmation(pending);
    clearPendingEmailConfirmation();
    expect(readPendingEmailConfirmation()).toBeNull();
  });

  it("never throws when storage is unavailable", () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    jest.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => savePendingEmailConfirmation(pending)).not.toThrow();
    expect(readPendingEmailConfirmation()).toBeNull();
    expect(() => clearPendingEmailConfirmation()).not.toThrow();
  });
});
