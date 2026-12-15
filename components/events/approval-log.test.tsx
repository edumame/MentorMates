import { render, screen, waitFor } from "@testing-library/react";
import { ApprovalStatus } from "@/lib/types";
import { ApprovalLog } from "./approval-log";

const submissionLog = {
  log_id: "log-1",
  event_id: "event-1",
  admin_user_id: "user-1",
  previous_status: ApprovalStatus.NotSubmitted,
  new_status: ApprovalStatus.Submitted,
  notes: "Event submitted for approval",
  created_at: "2026-11-01T12:00:00.000Z",
  admin_name: "Olive Organizer",
  admin_email: "olive@example.com",
};

describe("ApprovalLog", () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  const respondWith = (logs: unknown[]) =>
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ logs }) });

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("lists the submission itself in the history (L15)", async () => {
    respondWith([submissionLog]);
    render(<ApprovalLog eventId="event-1" currentStatus={ApprovalStatus.Submitted} />);

    expect(await screen.findByText("Approval History")).toBeInTheDocument();
    expect(screen.getByText("(1 entry)")).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
    expect(screen.getByText("Olive Organizer")).toBeInTheDocument();
    expect(screen.getByText(/Event submitted for approval/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/events/event-1/logs");
  });

  it("shows a submitted event with no logged entry as submitted, not as having no history", async () => {
    respondWith([]);
    render(<ApprovalLog eventId="event-1" currentStatus={ApprovalStatus.Submitted} />);

    expect(
      await screen.findByText("Submitted for approval. The submission time was not recorded.")
    ).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
    expect(screen.queryByText("No approval history yet")).not.toBeInTheDocument();
  });

  it.each([ApprovalStatus.NotSubmitted, ApprovalStatus.Approved, ApprovalStatus.Rejected, null, undefined])(
    "keeps the empty state when there are no entries and the status is %s",
    async (status) => {
      respondWith([]);
      render(<ApprovalLog eventId="event-1" currentStatus={status} />);

      expect(await screen.findByText("No approval history yet")).toBeInTheDocument();
    }
  );

  it("refetches the history when the saved status changes", async () => {
    respondWith([]);
    const { rerender } = render(
      <ApprovalLog eventId="event-1" currentStatus={ApprovalStatus.Submitted} />
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    respondWith([{ ...submissionLog, log_id: "log-2", new_status: ApprovalStatus.Approved, previous_status: ApprovalStatus.Submitted }]);
    rerender(<ApprovalLog eventId="event-1" currentStatus={ApprovalStatus.Approved} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Approved")).toBeInTheDocument();
  });

  it("reports a failed load", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    render(<ApprovalLog eventId="event-1" currentStatus={ApprovalStatus.Submitted} />);

    expect(await screen.findByText("Failed to fetch approval logs")).toBeInTheDocument();
  });
});
