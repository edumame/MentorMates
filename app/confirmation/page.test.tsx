import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ConfirmationPage from "./page";
import {
  RESEND_COOLDOWN_SECONDS,
  savePendingEmailConfirmation,
} from "@/features/user/authentication/pending-email-confirmation";

const mockResend = jest.fn();

jest.mock("@/app/utils/supabase/client", () => ({
  createClient: () => ({
    auth: { resend: (...args: unknown[]) => mockResend(...args) },
  }),
}));

const pending = {
  email: "dev@local.test",
  emailRedirectTo: "http://localhost/auth/callback?returnUrl=%2Fevents%2F1",
};

const resendButton = () => screen.getByRole("button", { name: /Resend email|Sending/ });

function finishCooldown() {
  act(() => {
    jest.advanceTimersByTime(RESEND_COOLDOWN_SECONDS * 1000);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  window.sessionStorage.clear();
  mockResend.mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("ConfirmationPage (L6)", () => {
  it("names the address the confirmation was sent to", () => {
    savePendingEmailConfirmation(pending);
    render(<ConfirmationPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Check Your Email" })).toBeInTheDocument();
    expect(screen.getByText("dev@local.test")).toBeInTheDocument();
  });

  it("falls back to generic copy and no resend button when the address is unknown", () => {
    render(<ConfirmationPage />);
    expect(screen.getByText(/confirmation email to your inbox/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Resend/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign up again" })).toHaveAttribute(
      "href",
      "/login?mode=signup"
    );
  });

  it("holds the resend button for the cooldown, counting down", () => {
    savePendingEmailConfirmation(pending);
    render(<ConfirmationPage />);
    expect(resendButton()).toBeDisabled();
    expect(resendButton()).toHaveTextContent(`Resend email in ${RESEND_COOLDOWN_SECONDS}s`);

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(resendButton()).toHaveTextContent(`Resend email in ${RESEND_COOLDOWN_SECONDS - 1}s`);

    fireEvent.click(resendButton());
    expect(mockResend).not.toHaveBeenCalled();

    finishCooldown();
    expect(resendButton()).toBeEnabled();
    expect(resendButton()).toHaveTextContent(/^Resend email$/);
  });

  it("resends to the same address and link, confirms it, and restarts the cooldown", async () => {
    savePendingEmailConfirmation(pending);
    render(<ConfirmationPage />);
    finishCooldown();

    fireEvent.click(resendButton());
    await waitFor(() => expect(mockResend).toHaveBeenCalledTimes(1));
    expect(mockResend).toHaveBeenCalledWith({
      type: "signup",
      email: pending.email,
      options: { emailRedirectTo: pending.emailRedirectTo },
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "We sent another confirmation email to dev@local.test."
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(resendButton()).toBeDisabled();
    expect(resendButton()).toHaveTextContent(`Resend email in ${RESEND_COOLDOWN_SECONDS}s`);
  });

  it("does not send twice while a resend is in flight", async () => {
    let resolve: (value: unknown) => void = () => {};
    mockResend.mockReturnValue(new Promise((r) => (resolve = r)));
    savePendingEmailConfirmation(pending);
    render(<ConfirmationPage />);
    finishCooldown();

    fireEvent.click(resendButton());
    expect(resendButton()).toBeDisabled();
    expect(resendButton()).toHaveTextContent("Sending...");
    fireEvent.click(resendButton());
    expect(mockResend).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolve({ data: {}, error: null });
    });
    expect(await screen.findByRole("status")).toBeInTheDocument();
  });

  it("shows a rate-limit error and makes the user wait again", async () => {
    mockResend.mockResolvedValue({
      data: null,
      error: { code: "over_email_send_rate_limit", status: 429, message: "raw provider text" },
    });
    savePendingEmailConfirmation(pending);
    render(<ConfirmationPage />);
    finishCooldown();

    fireEvent.click(resendButton());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/wait a minute/);
    expect(alert).not.toHaveTextContent(/raw provider text/);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(resendButton()).toBeDisabled();
  });

  it("shows a generic error and allows an immediate retry for other failures", async () => {
    mockResend.mockResolvedValueOnce({ data: null, error: { status: 500, message: "boom" } });
    savePendingEmailConfirmation(pending);
    render(<ConfirmationPage />);
    finishCooldown();

    fireEvent.click(resendButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't resend/);
    expect(resendButton()).toBeEnabled();

    // A successful retry replaces the error with the confirmation.
    fireEvent.click(resendButton());
    expect(await screen.findByRole("status")).toHaveTextContent(/sent another confirmation email/);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the network message when the request itself fails", async () => {
    mockResend.mockRejectedValue(new TypeError("Failed to fetch"));
    savePendingEmailConfirmation(pending);
    render(<ConfirmationPage />);
    finishCooldown();

    fireEvent.click(resendButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(/can't reach the sign-in service/);
    expect(resendButton()).toBeEnabled();
  });
});
