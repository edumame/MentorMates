/**
 * Must mirror Supabase Auth's `minimum_password_length` (supabase/config.toml
 * locally, Auth settings on the hosted project). Supabase enforces the real
 * rule; this constant only keeps the client check and the copy in step with it.
 */
export const MIN_PASSWORD_LENGTH = 6;

/** Shown under the sign-up password field. States the rule that is enforced. */
export const PASSWORD_RULE_HINT = `Must be at least ${MIN_PASSWORD_LENGTH} characters. A long, unique password is best.`;

export const PASSWORD_TOO_SHORT_MESSAGE = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;

export const PASSWORDS_DO_NOT_MATCH_MESSAGE =
  "Passwords do not match. Please re-enter them.";

export type PasswordValidationResult =
  | { valid: true }
  | { valid: false; message: string };

/** Client-side checks for choosing a new password (sign-up). */
export function validateNewPassword(
  password: string,
  confirmPassword: string
): PasswordValidationResult {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { valid: false, message: PASSWORD_TOO_SHORT_MESSAGE };
  }
  if (password !== confirmPassword) {
    return { valid: false, message: PASSWORDS_DO_NOT_MATCH_MESSAGE };
  }
  return { valid: true };
}
