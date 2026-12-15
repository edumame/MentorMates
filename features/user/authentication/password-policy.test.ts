import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_RULE_HINT,
  PASSWORD_TOO_SHORT_MESSAGE,
  PASSWORDS_DO_NOT_MATCH_MESSAGE,
  validateNewPassword,
} from "./password-policy";

describe("password policy", () => {
  it("states the enforced minimum in the hint and the error", () => {
    expect(PASSWORD_RULE_HINT).toContain(`at least ${MIN_PASSWORD_LENGTH} characters`);
    expect(PASSWORD_TOO_SHORT_MESSAGE).toContain(`at least ${MIN_PASSWORD_LENGTH} characters`);
  });

  it("rejects a password below the minimum, before checking the confirmation", () => {
    const short = "a".repeat(MIN_PASSWORD_LENGTH - 1);
    expect(validateNewPassword(short, "different")).toEqual({
      valid: false,
      message: PASSWORD_TOO_SHORT_MESSAGE,
    });
  });

  it("accepts a password of exactly the minimum length when confirmed", () => {
    const exact = "a".repeat(MIN_PASSWORD_LENGTH);
    expect(validateNewPassword(exact, exact)).toEqual({ valid: true });
  });

  it.each([
    ["different text", "password123", "password124"],
    ["empty confirmation", "password123", ""],
    ["case difference", "password123", "Password123"],
    ["trailing space", "password123", "password123 "],
  ])("rejects a mismatched confirmation (%s)", (_name, password, confirm) => {
    expect(validateNewPassword(password, confirm)).toEqual({
      valid: false,
      message: PASSWORDS_DO_NOT_MATCH_MESSAGE,
    });
  });
});
