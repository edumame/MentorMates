import {
  getNetworkErrorMessage,
  getPasswordResetErrorMessage,
  getResendConfirmationErrorMessage,
  getSignUpErrorMessage,
  isRateLimitError,
  GENERIC_SIGN_UP_ERROR,
} from "./auth-messages";
import { MIN_PASSWORD_LENGTH } from "@/features/user/authentication/password-policy";

describe("auth messages (PUB-016)", () => {
  it.each([
    [{ code: "user_already_exists" }, /already exists/],
    [{ code: "email_exists" }, /already exists/],
    [{ code: "over_email_send_rate_limit" }, /Too many attempts/],
    [{ status: 429 }, /Too many attempts/],
    [{ code: "weak_password" }, /stronger password/],
    [{ code: "email_address_invalid" }, /valid email/],
    [{ code: "something_new" }, new RegExp(GENERIC_SIGN_UP_ERROR.replace(/\./g, "\\."))],
    [null, /couldn't create your account/],
  ])("maps sign-up error %p", (error, expected) => {
    expect(getSignUpErrorMessage(error)).toMatch(expected);
  });

  it("maps reset errors without echoing raw provider text", () => {
    expect(getPasswordResetErrorMessage({ code: "over_request_rate_limit" })).toMatch(/Too many/);
    expect(getPasswordResetErrorMessage({ message: "internal db detail" })).not.toMatch(/internal db/);
  });

  it("states the real minimum length in the weak-password message", () => {
    expect(getSignUpErrorMessage({ code: "weak_password" })).toContain(
      `at least ${MIN_PASSWORD_LENGTH} characters`
    );
  });

  it.each([
    [{ code: "over_email_send_rate_limit" }, true],
    [{ status: 429 }, true],
    [{ message: "Email rate limit exceeded" }, true],
    [{ code: "unexpected_failure", status: 500 }, false],
    [null, false],
    [undefined, false],
  ])("detects rate limiting for %p", (error, expected) => {
    expect(isRateLimitError(error)).toBe(expected);
  });

  it("maps resend errors without echoing raw provider text", () => {
    expect(getResendConfirmationErrorMessage({ status: 429 })).toMatch(/wait a minute/);
    const generic = getResendConfirmationErrorMessage({ message: "internal smtp detail" });
    expect(generic).toMatch(/couldn't resend/);
    expect(generic).not.toMatch(/smtp/);
  });

  it("only includes setup hints in development", () => {
    expect(getNetworkErrorMessage("production")).not.toMatch(/env\.local/);
    expect(getNetworkErrorMessage("test")).not.toMatch(/env\.local/);
    expect(getNetworkErrorMessage("development")).toMatch(/env\.local/);
  });
});
