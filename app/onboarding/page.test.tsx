import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import OnboardingPage from "./page";

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockGetUser = jest.fn();
const mockProfileLookup = jest.fn();
let mockSearchParams = new URLSearchParams();
// Stable object: the page's effect depends on the router.
const mockRouter = { push: mockPush, replace: mockReplace };

jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => mockSearchParams,
}));

jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getUser: () => mockGetUser() },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => mockProfileLookup() }) }),
    }),
  },
}));

jest.mock("@/components/ui/testimonial-carousel", () => ({
  TestimonialPanelDesktop: () => null,
  TestimonialPanelMobile: () => null,
}));

const NAME_EVENT = "mentormates:profile-display-name-changed";
const user = { id: "user-1", email: "ada@example.com", user_metadata: {} };

const nameInput = () => screen.findByLabelText("What should we call you?");
const continueButton = () => screen.getByRole("button", { name: "Continue" });

function mockFetch(ok = true) {
  const fetchMock = jest.fn(async () =>
    ({ ok, json: async () => (ok ? { success: true } : { error: "nope" }) }) as Response
  );
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function sentBody(fetchMock: jest.Mock) {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toBe("/api/onboarding");
  return JSON.parse(init.body as string);
}

function listenForPublishedNames() {
  const published: Array<{ userId: string; displayName: string }> = [];
  const listener = (event: Event) =>
    published.push((event as CustomEvent<{ userId: string; displayName: string }>).detail);
  window.addEventListener(NAME_EVENT, listener);
  return { published, stop: () => window.removeEventListener(NAME_EVENT, listener) };
}

async function answerAllSteps() {
  fireEvent.click(screen.getByRole("radio", { name: /Intermediate/ }));
  fireEvent.click(continueButton());
  fireEvent.click(await screen.findByRole("checkbox", { name: "Build a project" }));
  fireEvent.click(continueButton());
  fireEvent.click(await screen.findByRole("radio", { name: "Founder" }));
  fireEvent.click(continueButton());
  fireEvent.click(await screen.findByRole("checkbox", { name: "Education" }));
  fireEvent.click(continueButton());
  fireEvent.click((await screen.findAllByRole("radio"))[0]);
  fireEvent.click(screen.getByRole("button", { name: "Get Started" }));
}

const originalFetch = global.fetch;

beforeAll(() => {
  // Radix radio/checkbox measure themselves; jsdom has no ResizeObserver.
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockSearchParams = new URLSearchParams();
  mockGetUser.mockResolvedValue({ data: { user }, error: null });
  mockProfileLookup.mockResolvedValue({
    data: { display_name: "ada", onboarding_metadata: null },
    error: null,
  });
});

afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

describe("OnboardingPage (L7)", () => {
  it("has a single H1 and a named logo link", async () => {
    render(<OnboardingPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Welcome to MentorMates/);
    expect(screen.getByRole("link", { name: "MentorMates home" })).toHaveAttribute("href", "/");
    await nameInput();
  });

  it("shows a loading status, not the questions, until the onboarding state is known", async () => {
    render(<OnboardingPage />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(screen.queryByText("How familiar are you with AI?")).not.toBeInTheDocument();
    await nameInput();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  describe("already completed", () => {
    beforeEach(() => {
      mockProfileLookup.mockResolvedValue({
        data: {
          display_name: "Ada",
          onboarding_metadata: { version: 3, completedAt: "2026-01-01T00:00:00.000Z" },
        },
        error: null,
      });
    });

    it("redirects home without showing the questions", async () => {
      render(<OnboardingPage />);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
      expect(screen.getByRole("status")).toHaveTextContent(/already completed onboarding/);
      expect(screen.queryByText("How familiar are you with AI?")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Skip for now" })).not.toBeInTheDocument();
    });

    it("redirects to a safe return URL when one is given", async () => {
      mockSearchParams = new URLSearchParams("returnUrl=/events/1");
      render(<OnboardingPage />);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/events/1"));
    });

    it("never redirects to an external return URL", async () => {
      mockSearchParams = new URLSearchParams("returnUrl=https://evil.example/x");
      render(<OnboardingPage />);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expect(mockReplace.mock.calls[0][0]).not.toMatch(/evil\.example/);
    });
  });

  it.each([
    ["who skipped onboarding", { version: 4, status: "skipped", skippedAt: "2026-01-01T00:00:00.000Z" }],
    ["who never started onboarding", null],
    ["with empty onboarding metadata", {}],
  ])("lets a user %s open the page", async (_name, onboarding_metadata) => {
    mockProfileLookup.mockResolvedValue({
      data: { display_name: "Ada", onboarding_metadata },
      error: null,
    });
    render(<OnboardingPage />);
    expect(await nameInput()).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it.each([
    ["the profile lookup fails", () => mockProfileLookup.mockResolvedValue({ data: null, error: new Error("db") })],
    ["the profile lookup throws", () => mockProfileLookup.mockRejectedValue(new Error("offline"))],
    ["there is no profile row", () => mockProfileLookup.mockResolvedValue({ data: null, error: null })],
    ["there is no signed-in user", () => mockGetUser.mockResolvedValue({ data: { user: null }, error: null })],
  ])("still shows the questions with a blank name when %s", async (_name, arrange) => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    arrange();
    render(<OnboardingPage />);
    expect(await nameInput()).toHaveValue("");
    expect(mockReplace).not.toHaveBeenCalled();
  });

  describe("display name prefill", () => {
    it("uses the saved profile name", async () => {
      mockProfileLookup.mockResolvedValue({
        data: { display_name: "Ada Lovelace", onboarding_metadata: null },
        error: null,
      });
      render(<OnboardingPage />);
      expect(await nameInput()).toHaveValue("Ada Lovelace");
    });

    it("uses the auth provider's name when the profile only has the email prefix", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { ...user, user_metadata: { full_name: "Ada L." } } },
        error: null,
      });
      render(<OnboardingPage />);
      expect(await nameInput()).toHaveValue("Ada L.");
    });

    it("stays blank rather than suggesting the email prefix", async () => {
      render(<OnboardingPage />);
      expect(await nameInput()).toHaveValue("");
    });
  });

  it("requires both a name and an answer before continuing from step 1", async () => {
    render(<OnboardingPage />);
    const input = await nameInput();
    expect(continueButton()).toBeDisabled();

    fireEvent.click(screen.getByRole("radio", { name: /Intermediate/ }));
    expect(continueButton()).toBeDisabled();

    fireEvent.change(input, { target: { value: "   " } });
    expect(continueButton()).toBeDisabled();

    fireEvent.change(input, { target: { value: "Ada" } });
    expect(continueButton()).toBeEnabled();
  });

  it("does not submit the form when Enter is pressed in the name field", async () => {
    const fetchMock = mockFetch();
    render(<OnboardingPage />);
    const input = await nameInput();
    fireEvent.change(input, { target: { value: "Ada" } });
    const notPrevented = fireEvent.keyDown(input, { key: "Enter" });
    expect(notPrevented).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("saves the trimmed name outside the answers and publishes it for the sidebar", async () => {
    const fetchMock = mockFetch();
    const names = listenForPublishedNames();
    try {
      render(<OnboardingPage />);
      fireEvent.change(await nameInput(), { target: { value: "  Ada Lovelace " } });
      await answerAllSteps();

      await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
      const body = sentBody(fetchMock);
      expect(body.displayName).toBe("Ada Lovelace");
      expect(body.version).toBe(3);
      expect(body.answers).not.toHaveProperty("displayName");
      expect(body.answers).toMatchObject({
        familiarity: "intermediate",
        mainGoals: ["build_project"],
        role: "founder",
        industries: ["education"],
      });
      expect(names.published).toEqual([{ userId: "user-1", displayName: "Ada Lovelace" }]);
    } finally {
      names.stop();
    }
  });

  it("does not publish a name or navigate when saving fails", async () => {
    mockFetch(false);
    const names = listenForPublishedNames();
    try {
      render(<OnboardingPage />);
      fireEvent.change(await nameInput(), { target: { value: "Ada Lovelace" } });
      await answerAllSteps();

      expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
      expect(names.published).toEqual([]);
      expect(mockPush).not.toHaveBeenCalled();
    } finally {
      names.stop();
    }
  });

  describe("skip", () => {
    it("keeps a name the user entered", async () => {
      const fetchMock = mockFetch();
      const names = listenForPublishedNames();
      try {
        render(<OnboardingPage />);
        fireEvent.change(await nameInput(), { target: { value: "Ada" } });
        fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));

        await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/"));
        expect(sentBody(fetchMock)).toMatchObject({
          version: 4,
          status: "skipped",
          displayName: "Ada",
        });
        expect(names.published).toEqual([{ userId: "user-1", displayName: "Ada" }]);
      } finally {
        names.stop();
      }
    });

    it("sends no name when the field is blank, so the saved name is untouched", async () => {
      const fetchMock = mockFetch();
      const names = listenForPublishedNames();
      try {
        render(<OnboardingPage />);
        await nameInput();
        fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));

        await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/"));
        expect(sentBody(fetchMock)).not.toHaveProperty("displayName");
        expect(names.published).toEqual([]);
      } finally {
        names.stop();
      }
    });
  });
});
