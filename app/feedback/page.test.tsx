import { render, screen } from "@testing-library/react";
import FeedbackPage from "./page";

// M12: the Feedback inbox empty state must match what the user's role does.
let mockSession: { user: { id: string } } | null = { user: { id: "u1" } };
let mockRolesResult: { data: Array<{ role: string }> | null; error: unknown } = { data: [], error: null };
const mockEq = jest.fn();
jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: mockSession } }) },
    from: (table: string) => ({
      select: () => ({
        eq: (...args: unknown[]) => {
          mockEq(table, ...args);
          return Promise.resolve(mockRolesResult);
        },
      }),
    }),
  },
}));

const originalFetch = global.fetch;
function mockFeedback(feedback: unknown[]) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ feedback, totalPages: 1 }),
  }) as unknown as typeof fetch;
}

beforeEach(() => {
  mockSession = { user: { id: "u1" } };
  mockRolesResult = { data: [], error: null };
  mockEq.mockClear();
  mockFeedback([]);
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

const PARTICIPANT_COPY = /Go join an event, submit a project and collect feedback/;

describe("FeedbackPage empty state by role", () => {
  it.each([
    ["a participant", [{ role: "participant" }]],
    ["a user with no event role", []],
    ["a judge who is also a participant elsewhere", [{ role: "judge" }, { role: "participant" }]],
  ])("keeps the participant copy for %s", async (_label, roles) => {
    mockRolesResult = { data: roles, error: null };
    render(<FeedbackPage />);

    expect(await screen.findByText(PARTICIPANT_COPY)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore event" })).toHaveAttribute("href", "/events");
    // Only the signed-in user's own roles are read.
    expect(mockEq).toHaveBeenCalledWith("user_event_roles", "user_id", "u1");
  });

  it("does not tell a judge to join an event or submit a project", async () => {
    mockRolesResult = { data: [{ role: "judge" }], error: null };
    render(<FeedbackPage />);

    expect(await screen.findByText(/As a judge you review and score projects/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No feedback received yet" })).toBeInTheDocument();
    expect(screen.queryByText(PARTICIPANT_COPY)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your events" })).toHaveAttribute("href", "/events");
  });

  it("points a mentor at the feedback they have given", async () => {
    mockRolesResult = { data: [{ role: "mentor" }], error: null };
    render(<FeedbackPage />);

    expect(await screen.findByText(/As a mentor you give feedback/)).toBeInTheDocument();
    expect(screen.queryByText(PARTICIPANT_COPY)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View feedback you've given" })).toHaveAttribute(
      "href",
      "/feedback/given"
    );
  });

  it("does not tell an organizer to submit a project", async () => {
    mockRolesResult = { data: [{ role: "organizer" }], error: null };
    render(<FeedbackPage />);

    expect(await screen.findByText(/As an organizer/)).toBeInTheDocument();
    expect(screen.queryByText(PARTICIPANT_COPY)).not.toBeInTheDocument();
  });

  it("falls back to the participant copy when roles cannot be loaded", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockRolesResult = { data: null, error: { message: "denied" } };
    render(<FeedbackPage />);

    expect(await screen.findByText(PARTICIPANT_COPY)).toBeInTheDocument();
  });

  it("falls back to the participant copy when signed out, without querying roles", async () => {
    mockSession = null;
    render(<FeedbackPage />);

    expect(await screen.findByText(PARTICIPANT_COPY)).toBeInTheDocument();
    expect(mockEq).not.toHaveBeenCalled();
  });

  it("shows feedback instead of any empty state when there is some", async () => {
    mockRolesResult = { data: [{ role: "judge" }], error: null };
    mockFeedback([
      {
        id: "f1",
        sender: { name: "Mia Mentor", avatar: null, role: "Mentor" },
        projectName: "Robo Garden",
        message: "Nice work",
        date: "2026-12-10T09:00:00.000Z",
        isRead: false,
      },
    ]);
    render(<FeedbackPage />);

    expect(await screen.findByText("Robo Garden")).toBeInTheDocument();
    expect(screen.queryByText("No feedback received yet")).not.toBeInTheDocument();
  });
});
