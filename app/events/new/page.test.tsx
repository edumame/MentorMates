import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import NewEventPage from "./page";
import type { WizardEventData } from "@/lib/types/wizard";

const push = jest.fn();
const toast = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, back: jest.fn() }),
}));
jest.mock("@/lib/hooks/use-toast", () => ({
  useToast: () => ({ toast }),
}));
jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({
        data: { session: { user: { id: "u1", email: "org@example.com" } } },
      })),
    },
    rpc: jest.fn(async () => ({ data: false })),
  },
}));
jest.mock("./components/DetailsStep", () => ({ DetailsStep: () => null }));
jest.mock("./components/WizardSubmissionStep", () => ({
  WizardSubmissionStep: () => null,
}));
jest.mock("./components/WizardJudgingStep", () => ({
  WizardJudgingStep: () => null,
}));
jest.mock("./components/WizardInviteStep", () => ({
  WizardInviteStep: () => null,
}));
jest.mock("./components/WizardShell", () => ({
  WizardShell: ({
    setEvent,
  }: {
    setEvent: (update: (prev: WizardEventData) => WizardEventData) => void;
  }) => (
    <>
    <button
      onClick={() =>
        setEvent((prev) => ({
          ...prev,
          tracks: [
            {
              client_id: "track-1",
              name: mockTrackName,
              description: "",
              label: "",
              prizes: [],
              criteria: [],
            },
          ],
        }))
      }
    >
      add track
    </button>
    <button
      onClick={() =>
        setEvent((prev) => ({
          ...prev,
          event_name: "Hack",
          event_date: "2026-12-01",
          location: "Online",
          submission_fields: [
            {
              id: "tech_stack",
              label: "Tech stack",
              type: "text",
              required: false,
              placeholder: "",
            },
          ],
        }))
      }
    >
      fill event
    </button>
    </>
  ),
}));

let mockTrackName = "";
const oldFetch = global.fetch;
const fetchMock = jest.fn();

function mockFieldsSave(save: () => Promise<unknown>) {
  fetchMock.mockImplementation((url: string) =>
    url === "/api/events"
      ? Promise.resolve({
          ok: true,
          json: async () => ({ event: { event_id: "e1", event_name: "Hack", slug: "hack" } }),
        })
      : save(),
  );
}

async function saveDraft() {
  render(<NewEventPage />);
  fireEvent.click(await screen.findByText("fill event"));
  await act(async () => {
    fireEvent.click(screen.getByText("Save Draft"));
  });
  await waitFor(() => expect(push).toHaveBeenCalledWith("/events/hack/overview"));
}

const titles = () => toast.mock.calls.map(([arg]) => arg.title);

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock;
});

afterAll(() => {
  global.fetch = oldFetch;
});

describe("NewEventPage submission field save", () => {
  it("reports a rejected save, and no success toast replaces it", async () => {
    mockFieldsSave(() =>
      Promise.resolve({
        ok: false,
        json: async () => ({
          error: "Locked submission fields cannot be removed.",
          code: "locked_field_missing",
        }),
      }),
    );

    await saveDraft();

    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: "Submission form not saved",
        description: expect.stringContaining("Locked submission fields cannot be removed."),
        variant: "destructive",
      }),
    );
    expect(titles()).not.toContain("Event saved as draft");
  });

  it("reports a rejected save whose body is not JSON", async () => {
    mockFieldsSave(() =>
      Promise.resolve({
        ok: false,
        json: async () => {
          throw new Error("not json");
        },
      }),
    );

    await saveDraft();

    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: "Submission form not saved",
        variant: "destructive",
      }),
    );
  });

  it("reports a network failure during the save", async () => {
    mockFieldsSave(() => Promise.reject(new Error("offline")));

    await saveDraft();

    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: "Submission form not saved",
        variant: "destructive",
      }),
    );
  });

  it("shows the normal success toast when the save works", async () => {
    mockFieldsSave(() => Promise.resolve({ ok: true, json: async () => ({ fields: [] }) }));

    await saveDraft();

    expect(titles()).toEqual(["Event saved as draft"]);
  });
});

describe("NewEventPage track names (M7)", () => {
  it.each([[""], ["   "]])("does not create an event with a track named %p", async (name) => {
    mockFieldsSave(() => Promise.resolve({ ok: true, json: async () => ({ fields: [] }) }));
    render(<NewEventPage />);
    fireEvent.click(await screen.findByText("fill event"));
    mockTrackName = name;
    fireEvent.click(screen.getByText("add track"));
    await act(async () => {
      fireEvent.click(screen.getByText("Save Draft"));
    });

    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Track name is required",
        description: "Give the unnamed track a name before saving.",
        variant: "destructive",
      }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("creates the event once the track is named", async () => {
    mockFieldsSave(() => Promise.resolve({ ok: true, json: async () => ({ fields: [] }) }));
    render(<NewEventPage />);
    fireEvent.click(await screen.findByText("fill event"));
    mockTrackName = "Best Overall";
    fireEvent.click(screen.getByText("add track"));
    await act(async () => {
      fireEvent.click(screen.getByText("Save Draft"));
    });

    await waitFor(() => expect(push).toHaveBeenCalledWith("/events/hack/overview"));
    const [, init] = fetchMock.mock.calls.find(([url]) => url === "/api/events")!;
    expect(JSON.parse(init.body).event.tracks[0].name).toBe("Best Overall");
  });
});

describe("NewEventPage signed-out redirect", () => {
  const { supabase } = jest.requireMock("@/lib/supabase") as {
    supabase: { auth: { getSession: jest.Mock } };
  };

  afterEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("sends a signed-out visitor to login with a returnUrl back to the wizard", async () => {
    window.history.pushState({}, "", "/events/new");
    supabase.auth.getSession.mockResolvedValueOnce({ data: { session: null } });

    render(<NewEventPage />);

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/login?returnUrl=%2Fevents%2Fnew"),
    );
    expect(screen.queryByText("fill event")).not.toBeInTheDocument();
  });

  it("keeps the query string in the returnUrl", async () => {
    window.history.pushState({}, "", "/events/new?template=hackathon&step=2");
    supabase.auth.getSession.mockResolvedValueOnce({ data: { session: null } });

    render(<NewEventPage />);

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/login?returnUrl=%2Fevents%2Fnew%3Ftemplate%3Dhackathon%26step%3D2",
      ),
    );
  });

  it("does not redirect a signed-in organizer", async () => {
    window.history.pushState({}, "", "/events/new");

    render(<NewEventPage />);

    expect(await screen.findByText("fill event")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
