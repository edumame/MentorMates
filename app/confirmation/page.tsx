"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/app/utils/supabase/client";
import { Button } from "@/components/ui/button";
import {
  getNetworkErrorMessage,
  getResendConfirmationErrorMessage,
  isRateLimitError,
} from "@/app/login/auth-messages";
import {
  readPendingEmailConfirmation,
  RESEND_COOLDOWN_SECONDS,
  type PendingEmailConfirmation,
} from "@/features/user/authentication/pending-email-confirmation";

type ResendFeedback =
  | { kind: "success"; message: string }
  | { kind: "error"; message: string }
  | null;

export default function ConfirmationPage() {
  // Read after mount: sessionStorage does not exist during server rendering.
  const [pending, setPending] = useState<PendingEmailConfirmation | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<ResendFeedback>(null);
  // The sign-up itself just sent an email, so the first resend waits too.
  const [cooldownSeconds, setCooldownSeconds] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    setPending(readPendingEmailConfirmation());
  }, []);

  const isCoolingDown = cooldownSeconds > 0;
  useEffect(() => {
    if (!isCoolingDown) return;
    const id = setInterval(
      () => setCooldownSeconds((seconds) => Math.max(0, seconds - 1)),
      1000
    );
    return () => clearInterval(id);
  }, [isCoolingDown]);

  const handleResend = async () => {
    if (!pending || isSending || isCoolingDown) return;
    setIsSending(true);
    setFeedback(null);
    try {
      const { error } = await createClient().auth.resend({
        type: "signup",
        email: pending.email,
        options: { emailRedirectTo: pending.emailRedirectTo },
      });
      if (error) {
        setFeedback({
          kind: "error",
          message: getResendConfirmationErrorMessage(error),
        });
        // Retrying straight away would only hit the same limit.
        if (isRateLimitError(error)) setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
        return;
      }
      setFeedback({
        kind: "success",
        message: `We sent another confirmation email to ${pending.email}.`,
      });
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch {
      setFeedback({ kind: "error", message: getNetworkErrorMessage() });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="max-h-screen bg-white flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-gray-100 py-8 px-4 shadow sm:rounded-lg sm:px-10">
          <div className="text-center">
            {/* Email icon */}
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-blue-100 mb-4">
              <svg
                className="h-6 w-6 text-blue-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                />
              </svg>
            </div>

            {/* Main heading */}
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Check Your Email
            </h1>

            {/* Subheading */}
            <p className="text-sm text-gray-600 mb-6">
              {pending ? (
                <>
                  We&apos;ve sent a confirmation email to{" "}
                  <strong className="break-all font-semibold text-gray-900">
                    {pending.email}
                  </strong>
                  . Please click the link in the email to verify your account.
                </>
              ) : (
                <>
                  We&apos;ve sent a confirmation email to your inbox. Please
                  click the link in the email to verify your account.
                </>
              )}
            </p>

            {/* Additional instructions */}
            <div className="text-left bg-gray-50 rounded-lg p-4 mb-6">
              <h2 className="text-sm font-medium text-gray-900 mb-2">
                What to do next:
              </h2>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• Check your inbox for our confirmation email</li>
                <li>• Don&apos;t forget to check your spam folder</li>
                <li>• Click the confirmation link in the email</li>
              </ul>
            </div>

            {/* Resend */}
            <div className="mb-6 space-y-3">
              {pending ? (
                <>
                  <p className="text-sm text-gray-600">
                    Didn&apos;t get it, or used the wrong address?{" "}
                    <Link
                      href="/login?mode=signup"
                      className="font-medium text-indigo-600 hover:text-indigo-500"
                    >
                      Sign up again
                    </Link>
                    .
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleResend()}
                    disabled={isSending || isCoolingDown}
                    className="w-full"
                  >
                    {isSending
                      ? "Sending..."
                      : isCoolingDown
                        ? `Resend email in ${cooldownSeconds}s`
                        : "Resend email"}
                  </Button>
                </>
              ) : (
                // Opened directly (or storage was cleared): we no longer know
                // the address, so resending is not possible from here.
                <p className="text-sm text-gray-600">
                  Didn&apos;t get an email?{" "}
                  <Link
                    href="/login?mode=signup"
                    className="font-medium text-indigo-600 hover:text-indigo-500"
                  >
                    Sign up again
                  </Link>{" "}
                  to send a new one.
                </p>
              )}
              {feedback?.kind === "success" && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800"
                >
                  {feedback.message}
                </div>
              )}
              {feedback?.kind === "error" && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {feedback.message}
                </div>
              )}
            </div>

            {/* Back to home link */}
            <Link
              href="/"
              className="text-sm text-indigo-600 hover:text-indigo-500"
            >
              ← Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
