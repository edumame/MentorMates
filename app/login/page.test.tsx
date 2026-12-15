import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import LoginPage from "./page";
import { renderToString } from "react-dom/server";
import { readPendingEmailConfirmation } from "@/features/user/authentication/pending-email-confirmation";
import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_RULE_HINT,
  PASSWORD_TOO_SHORT_MESSAGE,
  PASSWORDS_DO_NOT_MATCH_MESSAGE,
} from "@/features/user/authentication/password-policy";

const mockPush = jest.fn();
const mockSignUp = jest.fn();
const mockSignInWithOAuth = jest.fn();
const mockSignInWithPassword = jest.fn();
const mockProfileUpsert = jest.fn();
const mockProfileLookup = jest.fn();
const mockResetPassword = jest.fn();
let mockSearchParams = new URLSearchParams("mode=signup");

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockSearchParams,
}));

jest.mock("@/features/user/authentication/redirect/RedirectProvider", () => ({
  useRedirect: () => ({
    consumeReturnUrl: (url: string | null, fallback: string) => url ?? fallback,
  }),
}));

jest.mock("@/app/utils/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signInWithOAuth: (...args: unknown[]) => mockSignInWithOAuth(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      resetPasswordForEmail: (...args: unknown[]) => mockResetPassword(...args),
    },
    from: () => ({
      upsert: (...args: unknown[]) => mockProfileUpsert(...args),
      select: () => ({ eq: () => ({ maybeSingle: () => mockProfileLookup() }) }),
    }),
  }),
}));

const termsCheckbox = () =>
  screen.getByRole("checkbox", { name: /I agree to the Terms of Service/i });
const marketingCheckbox = () =>
  screen.getByRole("checkbox", { name: /Send me occasional emails/i });
const termsError = () =>
  screen.queryByText(/Please accept the Terms of Service and Privacy Policy/i);

function fillCredentials() {
  fireEvent.change(screen.getByPlaceholderText("Email"), {
    target: { value: "dev@local.test" },
  });
  fireEvent.change(screen.getByPlaceholderText("Password"), {
    target: { value: "password123" },
  });
  // Only rendered in sign-up mode.
  const confirm = screen.queryByPlaceholderText("Confirm password");
  if (confirm) {
    fireEvent.change(confirm, { target: { value: "password123" } });
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  window.sessionStorage.clear();
  mockSearchParams = new URLSearchParams("mode=signup");
  mockSignUp.mockResolvedValue({ error: null });
  mockSignInWithOAuth.mockResolvedValue({ error: null });
  mockSignInWithPassword.mockResolvedValue({ data: { user: null }, error: null });
  mockProfileUpsert.mockResolvedValue({ error: null });
  mockProfileLookup.mockResolvedValue({
    data: { onboarding_metadata: null },
    error: null,
  });
});

describe("sign-up consent", () => {
  it("shows unchecked terms and mailing checkboxes with policy links", async () => {
    render(<LoginPage />);
    expect(await screen.findByRole("heading", { name: "Sign Up" })).toBeInTheDocument();
    expect(termsCheckbox()).not.toBeChecked();
    expect(marketingCheckbox()).not.toBeChecked();
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  });

  it("blocks email sign-up until terms are accepted, then clears the error", async () => {
    render(<LoginPage />);
    fillCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
    expect(termsError()).toBeInTheDocument();
    expect(mockSignUp).not.toHaveBeenCalled();

    fireEvent.click(termsCheckbox());
    expect(termsError()).not.toBeInTheDocument();
  });

  it("blocks Google sign-up until terms are accepted", async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole("button", { name: /Sign up with Google/i }));
    expect(termsError()).toBeInTheDocument();
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
  });

  it.each([
    [true, expect.any(String)],
    [false, null],
  ])("sends consent metadata with email sign-up (marketing=%p)", async (optIn, optInAt) => {
    render(<LoginPage />);
    fillCredentials();
    fireEvent.click(termsCheckbox());
    if (optIn) fireEvent.click(marketingCheckbox());
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledTimes(1));
    expect(mockSignUp.mock.calls[0][0].options.data).toEqual({
      terms_accepted_at: expect.any(String),
      terms_version: expect.any(String),
      marketing_opt_in: optIn,
      marketing_opt_in_at: optInAt,
    });
  });

  it("passes consent through the Google OAuth callback URL", async () => {
    render(<LoginPage />);
    fireEvent.click(termsCheckbox());
    fireEvent.click(marketingCheckbox());
    fireEvent.click(screen.getByRole("button", { name: /Sign up with Google/i }));

    await waitFor(() => expect(mockSignInWithOAuth).toHaveBeenCalledTimes(1));
    const redirectTo = new URL(mockSignInWithOAuth.mock.calls[0][0].options.redirectTo);
    expect(redirectTo.pathname).toBe("/auth/callback");
    expect(redirectTo.searchParams.get("returnUrl")).toBe("/");
    expect(redirectTo.searchParams.get("acceptTerms")).toBe("1");
    expect(redirectTo.searchParams.get("marketingOptIn")).toBe("1");
  });

  it("explains why when the OAuth callback sends a new account back to accept terms", async () => {
    mockSearchParams = new URLSearchParams("mode=signup&termsRequired=1");
    render(<LoginPage />);
    expect(await screen.findByRole("heading", { name: "Sign Up" })).toBeInTheDocument();
    expect(termsError()).toBeInTheDocument();

    fireEvent.click(termsCheckbox());
    expect(termsError()).not.toBeInTheDocument();
  });

  it("shows no terms error on a plain sign-up page", async () => {
    render(<LoginPage />);
    expect(await screen.findByRole("heading", { name: "Sign Up" })).toBeInTheDocument();
    expect(termsError()).not.toBeInTheDocument();
  });
});

describe("sign-in", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
  });

  it("keeps server-rendered controls disabled until client handlers are ready", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(<LoginPage />);
    expect(container.querySelector("fieldset")).toHaveAttribute("disabled");
    expect(container.querySelector('[role="status"]')).toHaveTextContent("Preparing sign-in");
    render(<LoginPage />);
    expect(screen.getByPlaceholderText("Email")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Sign In" })).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("initializes missing profiles without overwriting returning users", async () => {
    mockSignInWithPassword.mockResolvedValue({ data: { user: {
      id: "returning-user", email: "dev@local.test", user_metadata: {},
      created_at: "2020-01-01T00:00:00Z",
    } }, error: null });
    // Already onboarded, so sign-in goes straight to the return URL.
    mockProfileLookup.mockResolvedValue({
      data: { onboarding_metadata: { version: 3, completedAt: "2026-01-01T00:00:00.000Z" } },
      error: null,
    });
    render(<LoginPage />);
    fillCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/"));
    expect(mockProfileUpsert).toHaveBeenCalledWith({
      uid: "returning-user", email: "dev@local.test", display_name: "dev",
      created_at: "2020-01-01T00:00:00Z",
    }, { onConflict: "uid", ignoreDuplicates: true });
  });

  it("reports profile initialization errors without announcing successful login", async () => {
    mockSignInWithPassword.mockResolvedValue({ data: { user: {
      id: "new-user", email: "dev@local.test", user_metadata: {},
    } }, error: null });
    mockProfileUpsert.mockResolvedValue({ error: { message: "Unavailable" } });
    render(<LoginPage />);
    fillCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect(await screen.findByText("Error signing in. Please sign up instead or try again.")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign In" })).toBeEnabled();
  });

  it("does not show consent checkboxes or require them", async () => {
    render(<LoginPage />);
    expect(await screen.findByRole("heading", { name: "Sign In" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /I agree/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /occasional emails/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));
    await waitFor(() => expect(mockSignInWithOAuth).toHaveBeenCalledTimes(1));
    const redirectTo = new URL(mockSignInWithOAuth.mock.calls[0][0].options.redirectTo);
    expect(redirectTo.searchParams.has("acceptTerms")).toBe(false);
  });
});

describe("post-auth routing for email/password", () => {
  const user = { id: "user-1", email: "dev@local.test" };
  const onboardedProfile = {
    data: { onboarding_metadata: { version: 3, completedAt: "2026-01-01T00:00:00.000Z" } },
    error: null,
  };

  async function submitSignUp() {
    render(<LoginPage />);
    fillCredentials();
    fireEvent.click(termsCheckbox());
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
    return mockPush.mock.calls[0][0] as string;
  }

  async function submitSignIn() {
    render(<LoginPage />);
    fillCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
    return mockPush.mock.calls[0][0] as string;
  }

  describe("sign-up", () => {
    beforeEach(() => {
      mockSearchParams = new URLSearchParams("mode=signup&returnUrl=/events/1");
    });

    it("routes the confirmation link through the auth callback with the return URL", async () => {
      await submitSignUp();
      const redirect = new URL(mockSignUp.mock.calls[0][0].options.emailRedirectTo);
      expect(redirect.pathname).toBe("/auth/callback");
      expect(redirect.searchParams.get("returnUrl")).toBe("/events/1");
    });

    it("sends a signed-in new user to onboarding, keeping the return URL", async () => {
      mockSignUp.mockResolvedValue({ data: { session: { user }, user }, error: null });
      expect(await submitSignUp()).toBe("/onboarding?returnUrl=%2Fevents%2F1");
      // Local dev (email confirmation off): no email was sent, nothing to resend.
      expect(readPendingEmailConfirmation()).toBeNull();
      expect(mockProfileUpsert).toHaveBeenCalledTimes(1);
    });

    it("still reaches onboarding when the best-effort profile sync fails", async () => {
      const log = jest.spyOn(console, "error").mockImplementation(() => {});
      mockSignUp.mockResolvedValue({ data: { session: { user }, user }, error: null });
      mockProfileUpsert.mockResolvedValue({ error: new Error("db") });
      expect(await submitSignUp()).toBe("/onboarding?returnUrl=%2Fevents%2F1");
      log.mockRestore();
    });

    it("shows the check-your-email page only when confirmation is pending", async () => {
      mockSignUp.mockResolvedValue({ data: { session: null, user }, error: null });
      expect(await submitSignUp()).toMatch(/\/confirmation$/);
      // The address stays out of the URL; the confirmation page reads it from here.
      expect(readPendingEmailConfirmation()).toEqual({
        email: "dev@local.test",
        emailRedirectTo: mockSignUp.mock.calls[0][0].options.emailRedirectTo,
      });
      expect(mockProfileUpsert).not.toHaveBeenCalled();
      expect(mockProfileLookup).not.toHaveBeenCalled();
    });
  });

  describe("sign-in", () => {
    beforeEach(() => {
      mockSearchParams = new URLSearchParams("returnUrl=/events/1");
      mockSignInWithPassword.mockResolvedValue({ data: { user }, error: null });
    });

    it("sends a user without onboarding state to onboarding", async () => {
      expect(await submitSignIn()).toBe("/onboarding?returnUrl=%2Fevents%2F1");
    });

    it("sends a user with no profile row to onboarding", async () => {
      mockProfileLookup.mockResolvedValue({ data: null, error: null });
      expect(await submitSignIn()).toBe("/onboarding?returnUrl=%2Fevents%2F1");
    });

    it("sends an already onboarded user straight to the return URL", async () => {
      mockProfileLookup.mockResolvedValue(onboardedProfile);
      expect(await submitSignIn()).toBe("/events/1");
    });

    it("does not block sign-in when the onboarding lookup fails", async () => {
      const log = jest.spyOn(console, "error").mockImplementation(() => {});
      mockProfileLookup.mockResolvedValue({ data: null, error: new Error("db") });
      expect(await submitSignIn()).toBe("/events/1");
      log.mockRestore();
    });
  });
});

describe("error and notice states (PUB-016)", () => {
  it("tells the user an account already exists, in an alert", async () => {
    mockSignUp.mockResolvedValue({ error: { code: "user_already_exists", message: "User already registered" } });
    render(<LoginPage />);
    await waitFor(() => expect(screen.getByLabelText("Email")).toBeEnabled());
    fillCredentials();
    fireEvent.click(termsCheckbox());
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(/already exists\. Sign in instead/);
  });

  it("shows the password-reset confirmation as a status notice, not an error", async () => {
    mockSearchParams = new URLSearchParams();
    mockResetPassword.mockResolvedValue({ error: null });
    render(<LoginPage />);
    await waitFor(() => expect(screen.getByLabelText("Email")).toBeEnabled());
    fillCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    expect(await screen.findByRole("status", { name: "" })).toHaveTextContent(/reset instructions/);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows user-facing copy when the auth service is unreachable", async () => {
    mockSearchParams = new URLSearchParams();
    mockSignInWithPassword.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<LoginPage />);
    await waitFor(() => expect(screen.getByLabelText("Email")).toBeEnabled());
    fillCredentials();
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/can't reach the sign-in service/);
    expect(alert).not.toHaveTextContent(/env\.local/);
  });
});

describe("sign-up password reassurance (L6)", () => {
  const passwordInput = () => screen.getByPlaceholderText("Password");
  const confirmInput = () => screen.getByPlaceholderText("Confirm password");

  it("states the real password rule and ties it to the password field", async () => {
    render(<LoginPage />);
    expect(await screen.findByText(PASSWORD_RULE_HINT)).toHaveAttribute("id", "password-hint");
    expect(PASSWORD_RULE_HINT).toContain(`${MIN_PASSWORD_LENGTH} characters`);
    expect(passwordInput()).toHaveAttribute("aria-describedby", "password-hint");
  });

  it("offers an independent show/hide toggle on each password field", async () => {
    render(<LoginPage />);
    const show = await screen.findByRole("button", { name: "Show password" });
    const showConfirm = screen.getByRole("button", { name: "Show confirm password" });
    expect(show).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(show);
    expect(passwordInput()).toHaveAttribute("type", "text");
    expect(show).toHaveAttribute("aria-pressed", "true");
    expect(confirmInput()).toHaveAttribute("type", "password");
    expect(showConfirm).toHaveAttribute("aria-pressed", "false");
    // Toggling must not submit the form.
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("blocks sign-up when the passwords do not match", async () => {
    render(<LoginPage />);
    fillCredentials();
    fireEvent.change(confirmInput(), { target: { value: "password124" } });
    expect(confirmInput()).toHaveAttribute("aria-invalid", "true");
    fireEvent.click(termsCheckbox());
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(PASSWORDS_DO_NOT_MATCH_MESSAGE);
    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign Up" })).toBeEnabled();
  });

  it("blocks sign-up when the confirmation is left empty", async () => {
    render(<LoginPage />);
    fillCredentials();
    fireEvent.change(confirmInput(), { target: { value: "" } });
    fireEvent.click(termsCheckbox());
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(PASSWORDS_DO_NOT_MATCH_MESSAGE);
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("reports a too-short password with the real minimum", async () => {
    render(<LoginPage />);
    fillCredentials();
    const short = "a".repeat(MIN_PASSWORD_LENGTH - 1);
    fireEvent.change(passwordInput(), { target: { value: short } });
    fireEvent.change(confirmInput(), { target: { value: short } });
    fireEvent.click(termsCheckbox());
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(PASSWORD_TOO_SHORT_MESSAGE);
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("does not ask sign-in users to confirm their password, and clears it when switching modes", async () => {
    render(<LoginPage />);
    fillCredentials();
    fireEvent.click(screen.getByRole("link", { name: "Log in" }));
    expect(screen.queryByPlaceholderText("Confirm password")).not.toBeInTheDocument();
    expect(screen.queryByText(PASSWORD_RULE_HINT)).not.toBeInTheDocument();
    expect(passwordInput()).not.toHaveAttribute("aria-describedby");
    expect(screen.getByRole("button", { name: "Show password" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Sign up" }));
    expect(confirmInput()).toHaveValue("");
  });
});

describe("accessible names (L17)", () => {
  it("names the logo link by its destination", async () => {
    render(<LoginPage />);
    expect(await screen.findByRole("link", { name: "MentorMates home" })).toHaveAttribute("href", "/");
  });

  it("names the Google button by its text only, with a decorative icon", async () => {
    mockSearchParams = new URLSearchParams();
    render(<LoginPage />);
    const google = await screen.findByRole("button", { name: "Sign in with Google" });
    expect(google.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("ties every checkbox to its label by id", async () => {
    mockSearchParams = new URLSearchParams();
    const { container, unmount } = render(<LoginPage />);
    const remember = await screen.findByRole("checkbox", { name: "Remember me" });
    expect(remember).toHaveAttribute("id", "remember-me");
    expect(container.querySelector('label[for="remember-me"]')).toHaveTextContent("Remember me");
    unmount();

    mockSearchParams = new URLSearchParams("mode=signup");
    const signUp = render(<LoginPage />);
    await screen.findByRole("heading", { name: "Sign Up" });
    expect(signUp.container.querySelector('label[for="accept-terms"]')).toContainElement(termsCheckbox());
    expect(signUp.container.querySelector('label[for="marketing-opt-in"]')).toContainElement(
      marketingCheckbox()
    );
  });
});
