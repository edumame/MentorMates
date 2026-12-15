import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { JoinEventButton } from "./join-event-button";

type QueryResult = { data: unknown; error: null; count?: number };

let mockSession: { user: { id: string } } | null;
let mockEventRow: Record<string, unknown>;
let mockPasswordRoles: string[];
let mockParticipantCount: number;

// Every query in the component is `from(table).select()...` ending in an
// awaited builder or `.maybeSingle()`, so one chainable, thenable builder per
// table is enough.
const mockTableResult = (table: string): QueryResult => {
  if (table === "events") return { data: mockEventRow, error: null };
  if (table === "user_event_roles") return { data: null, error: null, count: mockParticipantCount };
  return { data: null, error: null };
};
const mockBuilder = (table: string) => {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order"]) builder[method] = () => builder;
  builder.maybeSingle = () => Promise.resolve(mockTableResult(table));
  builder.then = (resolve: (value: QueryResult) => unknown) => Promise.resolve(mockTableResult(table)).then(resolve);
  return builder;
};

jest.mock("@/lib/supabase", () => ({
  supabase: {
    from: (table: string) => mockBuilder(table),
    rpc: jest.fn(async () => ({ data: mockPasswordRoles, error: null })),
    auth: { getSession: jest.fn(async () => ({ data: { session: mockSession } })) },
  },
}));
const mockPush = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush, refresh: jest.fn() }) }));
jest.mock("@/features/user/authentication/redirect/RedirectProvider", () => ({
  useRedirect: () => ({ setReturnUrl: jest.fn() }),
}));
jest.mock("@/features/intake-forms/components/IntakeFormDialog", () => ({ IntakeFormDialog: () => null }));
jest.mock("@/lib/hooks/use-toast", () => ({ toast: jest.fn() }));

const fetchMock = jest.fn();
const realFetch = global.fetch;

const openJoinDialog = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Join Event" }));
  return screen.findByRole("dialog");
};

describe("JoinEventButton role step (L4)", () => {
  beforeEach(() => {
    // Radix warns that this dialog has no Description element (pre-existing,
    // unrelated to the role step); keep the test output readable.
    jest.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.clear();
    mockPush.mockClear();
    mockSession = { user: { id: "u1" } };
    mockPasswordRoles = [];
    mockParticipantCount = 0;
    mockEventRow = {
      event_id: "e1",
      event_name: "Farm Hack",
      paid: false,
      slug: "farm-hack",
      role_labels: null,
      participant_capacity: null,
      require_participant_approval: false,
    };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (String(url).includes("intake-form/status") ? { hasActiveForm: false, completed: false } : {}),
    }));
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  it("skips the role picker when Participant is the only role and confirms the join directly", async () => {
    render(<JoinEventButton eventId="e1" eventName="Fallback name" />);
    const dialog = await openJoinDialog();

    expect(screen.getByRole("heading", { name: "Join Farm Hack" })).toBeInTheDocument();
    expect(screen.queryByText("Choose Your Role")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(dialog).toHaveTextContent("You're joining as Participant.");

    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/events/farm-hack/overview"));
    const verifyCall = fetchMock.mock.calls.find(([url]) => url === "/api/roles/verify");
    expect(JSON.parse(verifyCall?.[1].body)).toEqual({ eventId: "e1", role: "participant", userId: "u1" });
  });

  it("uses the event's custom label for the single role", async () => {
    mockEventRow.role_labels = { participant: "AI Builder" };
    render(<JoinEventButton eventId="e1" eventName="Farm Hack" />);

    expect(await openJoinDialog()).toHaveTextContent("You're joining as AI Builder.");
  });

  it("keeps the approval note and 'Request to Join' label without the picker", async () => {
    mockEventRow.require_participant_approval = true;
    render(<JoinEventButton eventId="e1" eventName="Farm Hack" />);
    await openJoinDialog();

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByText("Your request will be reviewed by the event organizers.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Request to Join" })).toBeEnabled();
  });

  it("keeps the 'event is full' block without the picker", async () => {
    mockEventRow.participant_capacity = 5;
    mockParticipantCount = 5;
    render(<JoinEventButton eventId="e1" eventName="Farm Hack" />);
    await openJoinDialog();

    expect(screen.getByText("This event is full for participants.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();
  });

  it("skips the picker for signed-out visitors too", async () => {
    mockSession = null;
    render(<JoinEventButton eventId="e1" eventName="Farm Hack" />);
    await openJoinDialog();

    expect(screen.getByRole("heading", { name: "Join Farm Hack" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("still shows the role picker when the event offers two or more roles", async () => {
    mockPasswordRoles = ["judge"];
    render(<JoinEventButton eventId="e1" eventName="Farm Hack" />);
    await openJoinDialog();

    expect(screen.getByRole("heading", { name: "Choose Your Role" })).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toBeInTheDocument();
    expect(screen.queryByText(/You're joining as/)).not.toBeInTheDocument();
  });
});
